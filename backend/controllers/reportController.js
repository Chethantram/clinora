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

// ─── GET /api/reports/patients ────────────────────────────────────────────────
// Returns all patients for the dropdown

exports.getPatientList = async (req, res) => {
  try {
    const doctorId = await getDoctorId(req.user.id);
    if (!doctorId)
      return res.status(404).json({ message: 'Doctor profile not found.' });

    const { data, error } = await supabaseAdmin
      .from('patients')
      .select('id, first_name, last_name, age, gender')
      .eq('doctor_id', doctorId)
      .order('first_name', { ascending: true });

    if (error) return res.status(500).json({ message: error.message });

    return res.status(200).json(data);

  } catch (err) {
    console.error('[getPatientList]', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
};

// ─── GET /api/reports/:patientId?range=6m|1y|all ─────────────────────────────
// Returns full report data for a single patient

exports.getPatientReport = async (req, res) => {
  const { patientId } = req.params;
  const range = req.query.range ?? '6m';

  try {
    const doctorId = await getDoctorId(req.user.id);
    if (!doctorId)
      return res.status(404).json({ message: 'Doctor profile not found.' });

    // Cache key includes range
    const cacheKey = `report:${patientId}:${range}`;
    const cached = await redis.get(cacheKey);
    if (cached) {
      console.log('[Cache] HIT — report');
      return res.status(200).json(JSON.parse(cached));
    }

    // Date filter
    const now = new Date();
    let fromDate = null;
    if (range === '6m') fromDate = new Date(now.setMonth(now.getMonth() - 6)).toISOString();
    if (range === '1y') fromDate = new Date(now.setFullYear(now.getFullYear() - 1)).toISOString();

    // Verify patient belongs to doctor
    const { data: patient, error: patientError } = await supabaseAdmin
      .from('patients')
      .select('id, first_name, last_name, age, gender, created_at')
      .eq('id', patientId)
      .eq('doctor_id', doctorId)
      .single();

    if (patientError || !patient)
      return res.status(404).json({ message: 'Patient not found.' });

    // Get all extractions for this patient within range
    let uploadsQuery = supabaseAdmin
      .from('uploads')
      .select('id, file_name, created_at')
      .eq('patient_id', patientId)
      .eq('doctor_id', doctorId)
      .order('created_at', { ascending: true });

    if (fromDate) uploadsQuery = uploadsQuery.gte('created_at', fromDate);

    const { data: uploads } = await uploadsQuery;
    const uploadIds = (uploads ?? []).map((u) => u.id);

    // Get extractions for those uploads
    let extractions = [];
    if (uploadIds.length > 0) {
      const { data: extractionData } = await supabaseAdmin
        .from('extractions')
        .select('id, upload_id, structured_json, raw_text, created_at')
        .in('upload_id', uploadIds)
        .order('created_at', { ascending: true });

      extractions = extractionData ?? [];
    }

    // Get latest AI insight for this patient
    const { data: insightData } = await supabaseAdmin
      .from('ai_insights')
      .select('id, summary, risks, drug_interactions, second_opinion, confidence_score, created_at')
      .eq('doctor_id', doctorId)
      .in('extraction_id', extractions.map((e) => e.id))
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    // ── Build chart data ───────────────────────────────────────────────────────

    // Track these biomarkers across extractions over time
    const TRACKED_TESTS = [
      'hba1c', 'hemoglobin a1c', 'a1c',
      'fasting glucose', 'glucose', 'blood glucose',
      'total cholesterol', 'cholesterol',
      'ldl', 'ldl cholesterol',
      'hdl', 'hdl cholesterol',
      'triglycerides',
      'creatinine',
      'systolic', 'diastolic',
      'blood pressure',
    ];

    const BIOMARKER_MAP = {
      'hba1c': 'HbA1c', 'hemoglobin a1c': 'HbA1c', 'a1c': 'HbA1c',
      'fasting glucose': 'Glucose', 'glucose': 'Glucose', 'blood glucose': 'Glucose',
      'total cholesterol': 'Cholesterol', 'cholesterol': 'Cholesterol',
      'ldl': 'LDL', 'ldl cholesterol': 'LDL',
      'hdl': 'HDL', 'hdl cholesterol': 'HDL',
      'triglycerides': 'Triglycerides',
      'creatinine': 'Creatinine',
      'systolic': 'Systolic BP', 'diastolic': 'Diastolic BP',
    };

    // Build time-series data points
    const timeSeriesMap = {}; // { date: { HbA1c: val, Glucose: val, ... } }

    const labHistory = []; // for the history table

    extractions.forEach((ext) => {
      const json = ext.structured_json;
      if (!json) return;

      const upload = (uploads ?? []).find((u) => u.id === ext.upload_id);
      const date = new Date(ext.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: '2-digit' });

      if (!timeSeriesMap[date]) timeSeriesMap[date] = { date };

      // Lab results
      if (Array.isArray(json.lab_results)) {
        json.lab_results.forEach((lab) => {
          const testName = lab.test?.toLowerCase() ?? '';
          const mapped = BIOMARKER_MAP[testName];
          const value = parseFloat(lab.value);

          if (mapped && !isNaN(value)) {
            timeSeriesMap[date][mapped] = value;
          }

          // Add to lab history table
          labHistory.push({
            date: new Date(ext.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
            fileName: upload?.file_name ?? 'Unknown',
            test: lab.test,
            value: `${lab.value} ${lab.unit ?? ''}`.trim(),
            referenceRange: lab.reference_range ?? '—',
            status: lab.status ?? 'unknown',
            extractionId: ext.id,
          });
        });
      }

      // Vitals — blood pressure
      if (json.vitals?.blood_pressure) {
        const bp = json.vitals.blood_pressure;
        const parts = bp.split('/');
        if (parts.length === 2) {
          timeSeriesMap[date]['Systolic BP'] = parseFloat(parts[0]);
          timeSeriesMap[date]['Diastolic BP'] = parseFloat(parts[1]);
        }
      }
    });

    const chartData = Object.values(timeSeriesMap);

    // ── Out of range alerts ────────────────────────────────────────────────────

    const NORMAL_RANGES = {
      'HbA1c':        { min: 0,   max: 5.6,  unit: '%' },
      'Glucose':      { min: 70,  max: 99,   unit: 'mg/dL' },
      'Cholesterol':  { min: 0,   max: 200,  unit: 'mg/dL' },
      'LDL':          { min: 0,   max: 100,  unit: 'mg/dL' },
      'HDL':          { min: 40,  max: 999,  unit: 'mg/dL' },
      'Triglycerides':{ min: 0,   max: 150,  unit: 'mg/dL' },
      'Creatinine':   { min: 0.6, max: 1.1,  unit: 'mg/dL' },
      'Systolic BP':  { min: 90,  max: 120,  unit: 'mmHg' },
      'Diastolic BP': { min: 60,  max: 80,   unit: 'mmHg' },
    };

    const alerts = [];
    const latest = chartData[chartData.length - 1] ?? {};

    Object.entries(NORMAL_RANGES).forEach(([biomarker, range]) => {
      const val = latest[biomarker];
      if (val === undefined) return;
      if (val < range.min || val > range.max) {
        alerts.push({
          biomarker,
          value: `${val} ${range.unit}`,
          severity: val > range.max * 1.2 || val < range.min * 0.8 ? 'critical' : 'warning',
          direction: val > range.max ? 'High' : 'Low',
        });
      }
    });

    const payload = {
      patient,
      chartData,
      labHistory,
      alerts,
      latestInsight: insightData ?? null,
      totalUploads: uploads?.length ?? 0,
      totalExtractions: extractions.length,
    };

    // Cache for 2 minutes
    await redis.set(cacheKey, JSON.stringify(payload), 'EX', 120);

    return res.status(200).json(payload);

  } catch (err) {
    console.error('[getPatientReport]', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
};