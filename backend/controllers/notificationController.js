require('dotenv').config();
const { supabaseAdmin } = require('../config/supabaseAdmin');
const redis = require('../config/redis');

const getDoctorId = async (authUserId) => {
  const { data, error } = await supabaseAdmin
    .from('doctors')
    .select('id')
    .eq('auth_user_id', authUserId)
    .single();
  if (error || !data) return null;
  return data.id;
};

// ─── GET /api/notifications ───────────────────────────────────────────────────
// Query: page, limit, unread_only

exports.getNotifications = async (req, res) => {
  const page  = parseInt(req.query.page ?? '1');
  const limit = parseInt(req.query.limit ?? '20');
  const unreadOnly = req.query.unread_only === 'true';
  const offset = (page - 1) * limit;

  try {
    const doctorId = await getDoctorId(req.user.id);
    if (!doctorId)
      return res.status(404).json({ message: 'Doctor profile not found.' });

    let query = supabaseAdmin
      .from('notifications')
      .select(`
        *,
        patients ( id, first_name, last_name ),
        appointments ( id, title, scheduled_at, token_number )
      `, { count: 'exact' })
      .eq('doctor_id', doctorId)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (unreadOnly) query = query.eq('is_read', false);

    const { data, error, count } = await query;

    if (error) return res.status(500).json({ message: error.message });

    // Unread count (always fetched fresh, not paginated)
    const { count: unreadCount } = await supabaseAdmin
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('doctor_id', doctorId)
      .eq('is_read', false);

    return res.status(200).json({
      notifications: data ?? [],
      unreadCount: unreadCount ?? 0,
      pagination: {
        total: count ?? 0,
        page,
        limit,
        totalPages: Math.ceil((count ?? 0) / limit),
      },
    });

  } catch (err) {
    console.error('[getNotifications]', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
};

// ─── GET /api/notifications/unread-count ──────────────────────────────────────

exports.getUnreadCount = async (req, res) => {
  try {
    const doctorId = await getDoctorId(req.user.id);
    if (!doctorId)
      return res.status(404).json({ message: 'Doctor profile not found.' });

    const { count } = await supabaseAdmin
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('doctor_id', doctorId)
      .eq('is_read', false);

    return res.status(200).json({ unreadCount: count ?? 0 });

  } catch (err) {
    console.error('[getUnreadCount]', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
};

// ─── PUT /api/notifications/:id/read ──────────────────────────────────────────

exports.markAsRead = async (req, res) => {
  const { id } = req.params;

  try {
    const doctorId = await getDoctorId(req.user.id);
    if (!doctorId)
      return res.status(404).json({ message: 'Doctor profile not found.' });

    const { error } = await supabaseAdmin
      .from('notifications')
      .update({ is_read: true })
      .eq('id', id)
      .eq('doctor_id', doctorId);

    if (error) return res.status(500).json({ message: error.message });

    return res.status(200).json({ message: 'Marked as read.' });

  } catch (err) {
    console.error('[markAsRead]', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
};

// ─── PUT /api/notifications/read-all ──────────────────────────────────────────

exports.markAllAsRead = async (req, res) => {
  try {
    const doctorId = await getDoctorId(req.user.id);
    if (!doctorId)
      return res.status(404).json({ message: 'Doctor profile not found.' });

    const { error } = await supabaseAdmin
      .from('notifications')
      .update({ is_read: true })
      .eq('doctor_id', doctorId)
      .eq('is_read', false);

    if (error) return res.status(500).json({ message: error.message });

    return res.status(200).json({ message: 'All notifications marked as read.' });

  } catch (err) {
    console.error('[markAllAsRead]', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
};

// ─── DELETE /api/notifications/:id ─────────────────────────────────────────────

exports.deleteNotification = async (req, res) => {
  const { id } = req.params;

  try {
    const doctorId = await getDoctorId(req.user.id);
    if (!doctorId)
      return res.status(404).json({ message: 'Doctor profile not found.' });

    const { error } = await supabaseAdmin
      .from('notifications')
      .delete()
      .eq('id', id)
      .eq('doctor_id', doctorId);

    if (error) return res.status(500).json({ message: error.message });

    return res.status(200).json({ message: 'Notification deleted.' });

  } catch (err) {
    console.error('[deleteNotification]', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
};

// ─── Internal helper — create a notification (used by other controllers) ──────

exports.createNotification = async ({ doctorId, patientId = null, appointmentId = null, type, title, message }) => {
  try {
    const { error } = await supabaseAdmin.from('notifications').insert({
      doctor_id: doctorId,
      patient_id: patientId,
      appointment_id: appointmentId,
      type,
      title,
      message,
    });

    if (error) {
      console.error('[createNotification] Error inserting notification:', error.message);
    }
  } catch (err) {
    console.error('[createNotification] Unexpected error:', err.message);
  }
};