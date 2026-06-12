require("dotenv").config();
const { supabaseAdmin } = require("../config/supabaseAdmin");
const redis = require("../config/redis");
const mailer = require("../config/mailer");
const { buildAppointmentEmail } = require("../utils/appointmentEmail");
const { createNotification } = require("./notificationController");

const getDoctorId = async (authUserId) => {
  const { data, error } = await supabaseAdmin
    .from("doctors")
    .select("id")
    .eq("auth_user_id", authUserId)
    .single();
  if (error || !data) return null;
  return data.id;
};

// ─── GET /api/dashboard ───────────────────────────────────────────────────────

exports.getDashboard = async (req, res) => {
  try {
    const doctorId = await getDoctorId(req.user.id);
    if (!doctorId)
      return res.status(404).json({ message: "Doctor profile not found." });

    const cacheKey = `dashboard:${doctorId}`;

    // Check cache
    const cached = await redis.get(cacheKey);
    if (cached) {
      console.log("[Cache] HIT — dashboard");
      return res.status(200).json(JSON.parse(cached));
    }

    const now = new Date();
    const next24h = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();

    // Run all queries in parallel
    const [
      totalPatientsRes,
      recentPatientsRes,
      appointmentsRes,
      auditLogsRes,
      latestInsightRes,
    ] = await Promise.all([
      // Total patient count
      supabaseAdmin
        .from("patients")
        .select("id", { count: "exact", head: true })
        .eq("doctor_id", doctorId),

      // Last 4 patients
      supabaseAdmin
        .from("patients")
        .select("id, first_name, last_name, age, gender, created_at")
        .eq("doctor_id", doctorId)
        .order("created_at", { ascending: false })
        .limit(4),

      // Upcoming appointments in next 24h
      supabaseAdmin
        .from("appointments")
        .select(
          "id, title, scheduled_at, status, patients(first_name, last_name)",
        )
        .eq("doctor_id", doctorId)
        .eq("status", "scheduled")
        .gte("scheduled_at", now.toISOString())
        .lte("scheduled_at", next24h)
        .order("scheduled_at", { ascending: true }),

      // Recent audit logs for activity feed
      supabaseAdmin
        .from("audit_logs")
        .select("id, action_type, created_at, patients(first_name, last_name)")
        .eq("doctor_id", doctorId)
        .order("created_at", { ascending: false })
        .limit(5),

      // Latest AI insight
      supabaseAdmin
        .from("ai_insights")
        .select(
          `
          id, summary, risks, confidence_score, created_at,
          extractions (
            uploads (
              patients ( first_name, last_name )
            )
          )
        `,
        )
        .eq("doctor_id", doctorId)
        .order("created_at", { ascending: false })
        .limit(1)
        .single(),
    ]);

    // High risk count — patients who have at least one critical insight risk
    const { data: highRiskData } = await supabaseAdmin
      .from("ai_insights")
      .select("id, risks")
      .eq("doctor_id", doctorId);

    const highRiskCount = (highRiskData ?? []).filter(
      (insight) =>
        Array.isArray(insight.risks) &&
        insight.risks.some(
          (r) => r.severity === "critical" || r.severity === "high",
        ),
    ).length;

    // Format recent patients
    const recentPatients = (recentPatientsRes.data ?? []).map((p) => ({
      id: p.id,
      initials:
        `${p.first_name.charAt(0)}${p.last_name?.charAt(0) ?? ""}`.toUpperCase(),
      name: `${p.first_name} ${p.last_name ?? ""}`.trim(),
      age: p.age,
      gender: p.gender,
      registeredAt: p.created_at,
    }));

    // Format activity feed from audit logs
    const ACTION_LABELS = {
      extraction: { icon: "🔬", title: "Data Extraction Completed" },
      ai_insight: { icon: "✨", title: "AI Insight Generated" },
      upload: { icon: "📄", title: "Document Uploaded" },
      login: { icon: "🔐", title: "Doctor Signed In" },
    };

    const recentActivity = (auditLogsRes.data ?? []).map((log) => {
      const label = ACTION_LABELS[log.action_type] ?? {
        icon: "📋",
        title: log.action_type,
      };
      const patientName = log.patients
        ? `${log.patients.first_name} ${log.patients.last_name ?? ""}`.trim()
        : null;
      const timeAgo = getTimeAgo(new Date(log.created_at));

      return {
        id: log.id,
        icon: label.icon,
        title: label.title,
        detail: patientName ? `Patient: ${patientName}` : "No patient linked",
        time: timeAgo,
      };
    });

    // Format latest insight
    const latestInsight = latestInsightRes.data
      ? {
          id: latestInsightRes.data.id,
          summary: latestInsightRes.data.summary,
          confidence_score: latestInsightRes.data.confidence_score,
          patientName: (() => {
            const p = latestInsightRes.data.extractions?.uploads?.patients;
            return p ? `${p.first_name} ${p.last_name ?? ""}`.trim() : null;
          })(),
          createdAt: latestInsightRes.data.created_at,
          topRisk: Array.isArray(latestInsightRes.data.risks)
            ? (latestInsightRes.data.risks.find(
                (r) => r.severity === "critical" || r.severity === "high",
              ) ??
              latestInsightRes.data.risks[0] ??
              null)
            : null,
        }
      : null;

    const payload = {
      metrics: {
        totalPatients: totalPatientsRes.count ?? 0,
        highRiskCount,
        upcomingAppointments: appointmentsRes.data?.length ?? 0,
      },
      recentPatients,
      upcomingAppointments: (appointmentsRes.data ?? []).map((a) => ({
        id: a.id,
        title: a.title,
        scheduledAt: a.scheduled_at,
        patientName: a.patients
          ? `${a.patients.first_name} ${a.patients.last_name ?? ""}`.trim()
          : "Unknown",
      })),
      recentActivity,
      latestInsight,
    };

    // Cache for 60 seconds — dashboard data is volatile
    await redis.set(cacheKey, JSON.stringify(payload), "EX", 60);

    return res.status(200).json(payload);
  } catch (err) {
    console.error("[getDashboard]", err);
    return res.status(500).json({ message: "Internal server error." });
  }
};

// ─── Appointments CRUD ────────────────────────────────────────────────────────

exports.getAppointments = async (req, res) => {
  try {
    const doctorId = await getDoctorId(req.user.id);
    if (!doctorId)
      return res.status(404).json({ message: "Doctor profile not found." });

    const { data, error } = await supabaseAdmin
      .from("appointments")
      .select("*, patients(first_name, last_name)")
      .eq("doctor_id", doctorId)
      .order("scheduled_at", { ascending: true });

    if (error) return res.status(500).json({ message: error.message });

    return res.status(200).json(data);
  } catch (err) {
    console.error("[getAppointments]", err);
    return res.status(500).json({ message: "Internal server error." });
  }
};

exports.createAppointment = async (req, res) => {
  const {
    patient_id,
    title,
    notes,
    scheduled_at,
    location,
    duration_minutes,
    requirements,
  } = req.body;

  if (!patient_id || !title || !scheduled_at)
    return res
      .status(400)
      .json({ message: "patient_id, title and scheduled_at are required." });

  try {
    const doctorId = await getDoctorId(req.user.id);
    if (!doctorId)
      return res.status(404).json({ message: "Doctor profile not found." });

    // Insert appointment
    const { data: appointment, error } = await supabaseAdmin
      .from("appointments")
      .insert({
        doctor_id: doctorId,
        patient_id,
        title,
        notes,
        scheduled_at,
        location: location ?? null,
        duration_minutes: duration_minutes ?? 30,
        requirements: requirements ?? [],
        status: "scheduled",
      })
      .select(
        `
        *,
        patients ( id, first_name, last_name, email ),
        doctors  ( id, name, specialization )
      `,
      )
      .single();

    if (error) return res.status(500).json({ message: error.message });

    // Create notification after verifying appointment was created
    await createNotification({
      doctorId,
      patientId: appointment.patient_id,
      appointmentId: appointment.id,
      type: "appointment_scheduled",
      title: "Appointment Scheduled",
      message: `Appointment "${appointment.title}" scheduled with ${appointment.patients?.first_name} ${appointment.patients?.last_name} for ${new Date(appointment.scheduled_at).toLocaleString()}. Token #${appointment.token_number}.`,
    });

    // Bust dashboard cache
    await redis.del(`dashboard:${doctorId}`);

    // Send email if patient has email
    const patientEmail = appointment.patients?.email;
    if (patientEmail) {
      try {
        const { html, text } = buildAppointmentEmail({
          patient: appointment.patients,
          doctor: appointment.doctors,
          appointment,
        });

        await mailer.sendMail({
          from: `"Clinora AI" <${process.env.SMTP_USER}>`,
          to: patientEmail,
          subject: `Appointment Confirmed — Token #${appointment.token_number} | ${appointment.title}`,
          text,
          html,
        });

        // Mark email sent
        await supabaseAdmin
          .from("appointments")
          .update({ email_sent: true })
          .eq("id", appointment.id);

        appointment.email_sent = true;
      } catch (mailErr) {
        console.error("[createAppointment] Email failed:", mailErr.message);
        // Don't fail the request if email fails
      }
    }

    return res.status(201).json(appointment);
  } catch (err) {
    console.error("[createAppointment]", err);
    return res.status(500).json({ message: "Internal server error." });
  }
};

exports.updateAppointment = async (req, res) => {
  const { id } = req.params;
  const { title, notes, scheduled_at, status } = req.body;

  try {
    const doctorId = await getDoctorId(req.user.id);
    if (!doctorId)
      return res.status(404).json({ message: "Doctor profile not found." });

    const { data, error } = await supabaseAdmin
      .from("appointments")
      .update({ title, notes, scheduled_at, status })
      .eq("id", id)
      .eq("doctor_id", doctorId)
      .select()
      .single();

    if (error || !data)
      return res.status(404).json({ message: "Appointment not found." });

    await redis.del(`dashboard:${doctorId}`);

    return res.status(200).json(data);
  } catch (err) {
    console.error("[updateAppointment]", err);
    return res.status(500).json({ message: "Internal server error." });
  }
};

exports.deleteAppointment = async (req, res) => {
  const { id } = req.params;

  try {
    const doctorId = await getDoctorId(req.user.id);
    if (!doctorId)
      return res.status(404).json({ message: "Doctor profile not found." });

    const { error } = await supabaseAdmin
      .from("appointments")
      .delete()
      .eq("id", id)
      .eq("doctor_id", doctorId);

    if (error)
      return res.status(404).json({ message: "Appointment not found." });

    await redis.del(`dashboard:${doctorId}`);

    return res.status(200).json({ message: "Appointment deleted." });
  } catch (err) {
    console.error("[deleteAppointment]", err);
    return res.status(500).json({ message: "Internal server error." });
  }
};

// ─── Helper ───────────────────────────────────────────────────────────────────

function getTimeAgo(date) {
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}
