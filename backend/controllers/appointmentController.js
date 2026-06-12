require('dotenv').config();
const { supabaseAdmin } = require('../config/supabaseAdmin');
const redis = require('../config/redis');
const mailer = require('../config/mailer');
const { buildAppointmentEmail } = require('../utils/appointmentEmail');
const { createNotification } = require('./notificationController');


const getDoctorId = async (authUserId) => {
  const { data, error } = await supabaseAdmin
    .from('doctors')
    .select('id, name, specialization')
    .eq('auth_user_id', authUserId)
    .single();
  if (error || !data) return null;
  return data;
};

// ─── GET /api/appointments ────────────────────────────────────────────────────
// Query: status, patient_id, from, to, page, limit

exports.getAppointments = async (req, res) => {
  const { status, patient_id, from, to } = req.query;
  const page  = parseInt(req.query.page  ?? '1');
  const limit = parseInt(req.query.limit ?? '10');
  const offset = (page - 1) * limit;

  try {
    const doctor = await getDoctorId(req.user.id);
    if (!doctor) return res.status(404).json({ message: 'Doctor profile not found.' });

    const cacheKey = `appointments:${doctor.id}:${page}:${status}:${patient_id}:${from}:${to}`;
    const cached = await redis.get(cacheKey);
    if (cached) {
      console.log('[Cache] HIT — appointments');
      return res.status(200).json(JSON.parse(cached));
    }

    let query = supabaseAdmin
      .from('appointments')
      .select(`
        *,
        patients ( id, first_name, last_name, email, age, gender )
      `, { count: 'exact' })
      .eq('doctor_id', doctor.id)
      .order('scheduled_at', { ascending: true })
      .range(offset, offset + limit - 1);

    if (status)     query = query.eq('status', status);
    if (patient_id) query = query.eq('patient_id', patient_id);
    if (from)       query = query.gte('scheduled_at', from);
    if (to)         query = query.lte('scheduled_at', to);

    const { data, error, count } = await query;

    if (error) return res.status(500).json({ message: error.message });

    const payload = {
      appointments: data ?? [],
      pagination: {
        total: count ?? 0,
        page,
        limit,
        totalPages: Math.ceil((count ?? 0) / limit),
      },
    };

    await redis.set(cacheKey, JSON.stringify(payload), 'EX', 60);

    return res.status(200).json(payload);

  } catch (err) {
    console.error('[getAppointments]', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
};

// ─── GET /api/appointments/:id ────────────────────────────────────────────────

exports.getAppointment = async (req, res) => {
  const { id } = req.params;

  try {
    const doctor = await getDoctorId(req.user.id);
    if (!doctor) return res.status(404).json({ message: 'Doctor profile not found.' });

    const { data, error } = await supabaseAdmin
      .from('appointments')
      .select(`*, patients ( id, first_name, last_name, email, age, gender )`)
      .eq('id', id)
      .eq('doctor_id', doctor.id)
      .single();

    if (error || !data)
      return res.status(404).json({ message: 'Appointment not found.' });

    return res.status(200).json(data);

  } catch (err) {
    console.error('[getAppointment]', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
};

// ─── PUT /api/appointments/:id ────────────────────────────────────────────────

exports.updateAppointment = async (req, res) => {
  const { id } = req.params;
  const { title, notes, scheduled_at, status, location, duration_minutes, requirements } = req.body;

  try {
    const doctor = await getDoctorId(req.user.id);
    if (!doctor) return res.status(404).json({ message: 'Doctor profile not found.' });

    const { data, error } = await supabaseAdmin
      .from('appointments')
      .update({
        title, notes, scheduled_at, status,
        location, duration_minutes, requirements,
      })
      .eq('id', id)
      .eq('doctor_id', doctor.id)
      .select(`*, patients ( id, first_name, last_name, email, age, gender )`)
      .single();

    if (error || !data)
      return res.status(404).json({ message: 'Appointment not found.' });

    // Create notifications after verifying data exists
    if (status === 'cancelled') {
      await createNotification({
        doctorId: doctor.id,
        patientId: data.patient_id,
        appointmentId: data.id,
        type: 'appointment_cancelled',
        title: 'Appointment Cancelled',
        message: `Appointment "${data.title}" with ${data.patients?.first_name} ${data.patients?.last_name} (Token #${data.token_number}) was cancelled.`,
      });
    } else if (scheduled_at) {
      await createNotification({
        doctorId: doctor.id,
        patientId: data.patient_id,
        appointmentId: data.id,
        type: 'appointment_rescheduled',
        title: 'Appointment Rescheduled',
        message: `Appointment "${data.title}" with ${data.patients?.first_name} ${data.patients?.last_name} rescheduled to ${new Date(data.scheduled_at).toLocaleString()}. Token #${data.token_number}.`,
      });
    }

    // Bust caches
    await Promise.all([
      redis.del(`dashboard:${doctor.id}`),
      redis.del(`appointments:${doctor.id}:*`),
    ]);

    // Resend email if rescheduled and patient has email
    if (scheduled_at && data.patients?.email) {
      try {
        const { html, text } = buildAppointmentEmail({
          patient:     data.patients,
          doctor,
          appointment: data,
        });

        await mailer.sendMail({
          from:    `"Clinora AI" <${process.env.SMTP_USER}>`,
          to:      data.patients.email,
          subject: `Appointment Rescheduled — Token #${data.token_number} | ${data.title}`,
          text,
          html,
        });
      } catch (mailErr) {
        console.error('[updateAppointment] Email failed:', mailErr.message);
      }
    }

    return res.status(200).json(data);

  } catch (err) {
    console.error('[updateAppointment]', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
};

// ─── DELETE /api/appointments/:id ─────────────────────────────────────────────

exports.deleteAppointment = async (req, res) => {
  const { id } = req.params;

  try {
    const doctor = await getDoctorId(req.user.id);
    if (!doctor) return res.status(404).json({ message: 'Doctor profile not found.' });

    const { error } = await supabaseAdmin
      .from('appointments')
      .delete()
      .eq('id', id)
      .eq('doctor_id', doctor.id);

    if (error)
      return res.status(404).json({ message: 'Appointment not found.' });

    await redis.del(`dashboard:${doctor.id}`);

    return res.status(200).json({ message: 'Appointment deleted.' });

  } catch (err) {
    console.error('[deleteAppointment]', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
};

// ─── POST /api/appointments/:id/resend-email ──────────────────────────────────

exports.resendEmail = async (req, res) => {
  const { id } = req.params;

  try {
    const doctor = await getDoctorId(req.user.id);
    if (!doctor) return res.status(404).json({ message: 'Doctor profile not found.' });

    const { data, error } = await supabaseAdmin
      .from('appointments')
      .select(`*, patients ( id, first_name, last_name, email )`)
      .eq('id', id)
      .eq('doctor_id', doctor.id)
      .single();

    if (error || !data)
      return res.status(404).json({ message: 'Appointment not found.' });

    if (!data.patients?.email)
      return res.status(400).json({ message: 'Patient has no email address.' });

    const { html, text } = buildAppointmentEmail({
      patient:     data.patients,
      doctor,
      appointment: data,
    });

    await mailer.sendMail({
      from:    `"Clinora AI" <${process.env.SMTP_USER}>`,
      to:      data.patients.email,
      subject: `Appointment Reminder — Token #${data.token_number} | ${data.title}`,
      text,
      html,
    });

    await supabaseAdmin
      .from('appointments')
      .update({ email_sent: true })
      .eq('id', id);

    return res.status(200).json({ message: 'Email resent successfully.' });

  } catch (err) {
    console.error('[resendEmail]', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
};