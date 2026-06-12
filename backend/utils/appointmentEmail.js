// Generates the HTML email for appointment confirmation

const formatDate = (iso) =>
  new Date(iso).toLocaleDateString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
  });

const formatTime = (iso) =>
  new Date(iso).toLocaleTimeString('en-US', {
    hour: '2-digit', minute: '2-digit', hour12: true,
  });

exports.buildAppointmentEmail = ({ patient, doctor, appointment }) => {
  const requirements = appointment.requirements?.length
    ? appointment.requirements.map((r) => `<li style="margin:4px 0;color:#374151;">• ${r}</li>`).join('')
    : '<li style="color:#6b7280;">No special requirements</li>';

  const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <div style="max-width:600px;margin:40px auto;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">
    
    <!-- Header -->
    <div style="background:linear-gradient(135deg,#1d4ed8,#2563eb);padding:40px 32px;text-align:center;">
      <div style="font-size:32px;margin-bottom:8px;">🏥</div>
      <h1 style="margin:0;color:#ffffff;font-size:24px;font-weight:700;">Appointment Confirmed</h1>
      <p style="margin:8px 0 0;color:rgba(255,255,255,0.8);font-size:14px;">Clinora AI — Clinical Precision</p>
    </div>

    <!-- Token Banner -->
    <div style="background:#eff6ff;border-bottom:2px solid #dbeafe;padding:20px 32px;text-align:center;">
      <p style="margin:0;font-size:12px;font-weight:700;color:#1d4ed8;text-transform:uppercase;letter-spacing:0.1em;">Your Token Number</p>
      <p style="margin:8px 0 0;font-size:48px;font-weight:900;color:#1d4ed8;line-height:1;">${appointment.token_number ?? '—'}</p>
      <p style="margin:4px 0 0;font-size:12px;color:#6b7280;">Please arrive 10 minutes before your scheduled time</p>
    </div>

    <!-- Body -->
    <div style="padding:32px;">
      <p style="margin:0 0 24px;font-size:16px;color:#111827;">
        Dear <strong>${patient.first_name} ${patient.last_name}</strong>,
      </p>
      <p style="margin:0 0 24px;font-size:14px;color:#6b7280;line-height:1.6;">
        Your appointment has been successfully scheduled. Please find the details below.
      </p>

      <!-- Appointment Card -->
      <div style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:12px;padding:24px;margin-bottom:24px;">
        <h2 style="margin:0 0 20px;font-size:16px;font-weight:700;color:#111827;">📋 Appointment Details</h2>
        
        <table style="width:100%;border-collapse:collapse;">
          <tr>
            <td style="padding:8px 0;font-size:13px;color:#6b7280;width:40%;">Title</td>
            <td style="padding:8px 0;font-size:13px;font-weight:600;color:#111827;">${appointment.title}</td>
          </tr>
          <tr style="border-top:1px solid #e5e7eb;">
            <td style="padding:8px 0;font-size:13px;color:#6b7280;">Doctor</td>
            <td style="padding:8px 0;font-size:13px;font-weight:600;color:#111827;">Dr. ${doctor.name}</td>
          </tr>
          <tr style="border-top:1px solid #e5e7eb;">
            <td style="padding:8px 0;font-size:13px;color:#6b7280;">Specialization</td>
            <td style="padding:8px 0;font-size:13px;font-weight:600;color:#111827;">${doctor.specialization ?? 'General'}</td>
          </tr>
          <tr style="border-top:1px solid #e5e7eb;">
            <td style="padding:8px 0;font-size:13px;color:#6b7280;">Date</td>
            <td style="padding:8px 0;font-size:13px;font-weight:600;color:#111827;">${formatDate(appointment.scheduled_at)}</td>
          </tr>
          <tr style="border-top:1px solid #e5e7eb;">
            <td style="padding:8px 0;font-size:13px;color:#6b7280;">Time</td>
            <td style="padding:8px 0;font-size:13px;font-weight:600;color:#111827;">${formatTime(appointment.scheduled_at)}</td>
          </tr>
          <tr style="border-top:1px solid #e5e7eb;">
            <td style="padding:8px 0;font-size:13px;color:#6b7280;">Duration</td>
            <td style="padding:8px 0;font-size:13px;font-weight:600;color:#111827;">${appointment.duration_minutes ?? 30} minutes</td>
          </tr>
          ${appointment.location ? `
          <tr style="border-top:1px solid #e5e7eb;">
            <td style="padding:8px 0;font-size:13px;color:#6b7280;">Location</td>
            <td style="padding:8px 0;font-size:13px;font-weight:600;color:#111827;">${appointment.location}</td>
          </tr>` : ''}
          ${appointment.notes ? `
          <tr style="border-top:1px solid #e5e7eb;">
            <td style="padding:8px 0;font-size:13px;color:#6b7280;">Notes</td>
            <td style="padding:8px 0;font-size:13px;color:#374151;">${appointment.notes}</td>
          </tr>` : ''}
        </table>
      </div>

      <!-- Requirements -->
      <div style="background:#fffbeb;border:1px solid #fde68a;border-radius:12px;padding:20px;margin-bottom:24px;">
        <h3 style="margin:0 0 12px;font-size:14px;font-weight:700;color:#92400e;">⚠️ Preparation Requirements</h3>
        <ul style="margin:0;padding:0;list-style:none;">
          ${requirements}
        </ul>
      </div>

      <!-- Status -->
      <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:12px;padding:16px;text-align:center;margin-bottom:24px;">
        <p style="margin:0;font-size:13px;font-weight:700;color:#15803d;">✓ Status: CONFIRMED</p>
      </div>

      <p style="margin:0;font-size:12px;color:#9ca3af;text-align:center;line-height:1.6;">
        If you need to reschedule or have questions, please contact your doctor directly.<br/>
        This is an automated message from Clinora AI.
      </p>
    </div>

    <!-- Footer -->
    <div style="background:#f9fafb;border-top:1px solid #e5e7eb;padding:20px 32px;text-align:center;">
      <p style="margin:0;font-size:11px;color:#9ca3af;">
        © ${new Date().getFullYear()} Clinora AI • Secure HIPAA Compliant Platform
      </p>
    </div>
  </div>
</body>
</html>`;

  const text = `
Appointment Confirmed — Clinora AI

Token Number: ${appointment.token_number ?? '—'}

Dear ${patient.first_name} ${patient.last_name},

Your appointment has been scheduled:

Title: ${appointment.title}
Doctor: Dr. ${doctor.name} (${doctor.specialization ?? 'General'})
Date: ${formatDate(appointment.scheduled_at)}
Time: ${formatTime(appointment.scheduled_at)}
Duration: ${appointment.duration_minutes ?? 30} minutes
${appointment.location ? `Location: ${appointment.location}` : ''}
${appointment.notes ? `Notes: ${appointment.notes}` : ''}

Requirements:
${appointment.requirements?.join('\n') ?? 'None'}

Status: CONFIRMED
`;

  return { html, text };
};