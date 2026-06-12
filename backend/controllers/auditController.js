require('dotenv').config();
const { supabaseAdmin } = require('../config/supabaseAdmin');
const redis = require('../config/redis');
const { Parser } = require('json2csv');

const getDoctorId = async (authUserId) => {
  const { data, error } = await supabaseAdmin
    .from('doctors')
    .select('id')
    .eq('auth_user_id', authUserId)
    .single();
  if (error || !data) return null;
  return data.id;
};

// ─── GET /api/audit ───────────────────────────────────────────────────────────
// Query params: page, limit, action_type, from, to

exports.getAuditLogs = async (req, res) => {
  const page       = parseInt(req.query.page ?? '1');
  const limit      = parseInt(req.query.limit ?? '10');
  const actionType = req.query.action_type ?? null;
  const from       = req.query.from ?? null;
  const to         = req.query.to ?? null;
  const offset     = (page - 1) * limit;

  try {
    const doctorId = await getDoctorId(req.user.id);
    if (!doctorId)
      return res.status(404).json({ message: 'Doctor profile not found.' });

    const cacheKey = `audit:${doctorId}:${page}:${limit}:${actionType}:${from}:${to}`;
    const cached = await redis.get(cacheKey);
    if (cached) {
      console.log('[Cache] HIT — audit logs');
      return res.status(200).json(JSON.parse(cached));
    }

    // ── Build query ───────────────────────────────────────────────────────────
    let query = supabaseAdmin
      .from('audit_logs')
      .select(`
        id,
        action_type,
        model_version,
        input_hash,
        output_hash,
        timestamp,
        created_at,
        patients ( id, first_name, last_name ),
        ai_insights ( id, confidence_score )
      `, { count: 'exact' })
      .eq('doctor_id', doctorId)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (actionType) query = query.eq('action_type', actionType);
    if (from)       query = query.gte('created_at', from);
    if (to)         query = query.lte('created_at', to);

    const { data, error, count } = await query;

    if (error) return res.status(500).json({ message: error.message });

    // ── Metrics (not paginated) ───────────────────────────────────────────────
    const [totalRes, weekRes, flaggedRes] = await Promise.all([
      // Total logs ever
      supabaseAdmin
        .from('audit_logs')
        .select('id', { count: 'exact', head: true })
        .eq('doctor_id', doctorId),

      // Logs this week
      supabaseAdmin
        .from('audit_logs')
        .select('id', { count: 'exact', head: true })
        .eq('doctor_id', doctorId)
        .gte('created_at', new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()),

      // Flagged = failed login attempts or unknown actions
      supabaseAdmin
        .from('audit_logs')
        .select('id', { count: 'exact', head: true })
        .eq('doctor_id', doctorId)
        .eq('action_type', 'failed_login'),
    ]);

    // ── Format logs ───────────────────────────────────────────────────────────
    const ACTION_META = {
      extraction:   { label: 'Data Extraction Completed', icon: '🔬', status: 'AUTHORIZED' },
      ai_insight:   { label: 'AI Insight Generated',      icon: '✨', status: 'AUTHORIZED' },
      upload:       { label: 'Document Uploaded',         icon: '📄', status: 'AUTHORIZED' },
      login:        { label: 'Doctor Signed In',          icon: '🔐', status: 'AUTHORIZED' },
      logout:       { label: 'Doctor Signed Out',         icon: '🚪', status: 'AUTHORIZED' },
      failed_login: { label: 'Failed Login Attempt',      icon: '⛔', status: 'BLOCKED'    },
      delete:       { label: 'Record Deleted',            icon: '🗑️', status: 'FLAGGED'    },
    };

    const STATUS_COLORS = {
      AUTHORIZED: 'bg-green-100 text-green-700',
      FLAGGED:    'bg-orange-100 text-orange-700',
      BLOCKED:    'bg-red-100 text-red-700',
    };

    const formatted = (data ?? []).map((log) => {
      const meta = ACTION_META[log.action_type] ?? {
        label: log.action_type, icon: '📋', status: 'AUTHORIZED'
      };

      const patientName = log.patients
        ? `${log.patients.first_name} ${log.patients.last_name ?? ''}`.trim()
        : null;

      return {
        id:          log.id,
        action:      meta.label,
        icon:        meta.icon,
        actionType:  log.action_type,
        status:      meta.status,
        statusColor: STATUS_COLORS[meta.status],
        patientName,
        patientId:   log.patients?.id ?? null,
        modelVersion: log.model_version ?? null,
        inputHash:   log.input_hash,
        outputHash:  log.output_hash,
        timestamp:   log.created_at,
        confidence:  log.ai_insights?.confidence_score ?? null,
      };
    });

    const payload = {
      logs: formatted,
      pagination: {
        total: count ?? 0,
        page,
        limit,
        totalPages: Math.ceil((count ?? 0) / limit),
      },
      metrics: {
        totalLogs:    totalRes.count ?? 0,
        weeklyLogs:   weekRes.count ?? 0,
        flaggedEvents: flaggedRes.count ?? 0,
      },
    };

    // Cache for 30 seconds — audit logs are volatile
    await redis.set(cacheKey, JSON.stringify(payload), 'EX', 30);

    return res.status(200).json(payload);

  } catch (err) {
    console.error('[getAuditLogs]', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
};

// ─── GET /api/audit/export ────────────────────────────────────────────────────
// Export all logs as CSV

exports.exportAuditCsv = async (req, res) => {
  const actionType = req.query.action_type ?? null;
  const from       = req.query.from ?? null;
  const to         = req.query.to ?? null;

  try {
    const doctorId = await getDoctorId(req.user.id);
    if (!doctorId)
      return res.status(404).json({ message: 'Doctor profile not found.' });

    let query = supabaseAdmin
      .from('audit_logs')
      .select(`
        id, action_type, model_version, input_hash, output_hash,
        timestamp, created_at,
        patients ( first_name, last_name )
      `)
      .eq('doctor_id', doctorId)
      .order('created_at', { ascending: false });

    if (actionType) query = query.eq('action_type', actionType);
    if (from)       query = query.gte('created_at', from);
    if (to)         query = query.lte('created_at', to);

    const { data, error } = await query;

    if (error) return res.status(500).json({ message: error.message });

    const rows = (data ?? []).map((log) => ({
      ID:           log.id,
      Action:       log.action_type,
      Patient:      log.patients
        ? `${log.patients.first_name} ${log.patients.last_name ?? ''}`.trim()
        : 'N/A',
      Model:        log.model_version ?? 'N/A',
      'Input Hash':  log.input_hash,
      'Output Hash': log.output_hash,
      Timestamp:    new Date(log.created_at).toLocaleString(),
    }));

    const parser = new Parser();
    const csv = parser.parse(rows);

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename=audit_logs.csv');
    return res.status(200).send(csv);

  } catch (err) {
    console.error('[exportAuditCsv]', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
};