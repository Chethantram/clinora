const { supabaseAdmin } = require('../config/supabaseAdmin');
const redis = require('../config/redis');

// Helper — get doctor row from auth user id
const getDoctorId = async (authUserId) => {
  const { data, error } = await supabaseAdmin
    .from('doctors')
    .select('id')
    .eq('auth_user_id', authUserId)
    .single();

  if (error || !data) return null;
  return data.id;
};

// ─── Get All Patients ─────────────────────────────────────────────────────────
// GET /api/patients

exports.getPatients = async (req, res) => {
  try {
    const doctorId = await getDoctorId(req.user.id);
    if (!doctorId)
      return res.status(404).json({ message: 'Doctor profile not found.' });

    // Check Redis cache
    const cached = await redis.get(`patients:${doctorId}`);
    if (cached) {
      console.log('[Cache] HIT — patients');
      return res.status(200).json(JSON.parse(cached));
    }

    console.log('[Cache] MISS — fetching patients from DB');

    const { data, error } = await supabaseAdmin
      .from('patients')
      .select('*')
      .eq('doctor_id', doctorId)
      .order('created_at', { ascending: false });

    if (error) return res.status(500).json({ message: error.message });

    // Cache for 2 minutes
    await redis.set(`patients:${doctorId}`, JSON.stringify(data), 'EX', 120);

    return res.status(200).json(data);

  } catch (err) {
    console.error('[getPatients]', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
};

// ─── Get Single Patient ───────────────────────────────────────────────────────
// GET /api/patients/:id

exports.getPatient = async (req, res) => {
  const { id } = req.params;

  try {
    const doctorId = await getDoctorId(req.user.id);
    if (!doctorId)
      return res.status(404).json({ message: 'Doctor profile not found.' });

    // Check Redis cache
    const cached = await redis.get(`patient:${id}`);
    if (cached) {
      const patient = JSON.parse(cached);
      // Security: verify that this cached patient belongs to the requesting doctor
      if (patient.doctor_id !== doctorId) {
        console.warn(`[Security] Unauthorized cache access attempt by doctor ${doctorId} for patient ${id}`);
        return res.status(403).json({ message: 'Access denied.' });
      }
      console.log('[Cache] HIT — patient');
      return res.status(200).json(patient);
    }

    console.log(`[Cache] MISS — fetching patient ${id} from DB`);

    const { data, error } = await supabaseAdmin
      .from('patients')
      .select('*')
      .eq('id', id)
      .eq('doctor_id', doctorId) // ensure doctor can only access their own patients
      .single();

    if (error || !data) {
      console.error('[getPatient] DB Error or Not Found:', error?.message || 'Empty data');
      return res.status(404).json({ message: 'Patient not found.' });
    }

    // Cache for 5 minutes
    await redis.set(`patient:${id}`, JSON.stringify(data), 'EX', 300);

    return res.status(200).json(data);

  } catch (err) {
    console.error('[getPatient]', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
};

// ─── Add Patient ──────────────────────────────────────────────────────────────
// POST /api/patients

exports.addPatient = async (req, res) => {
  const { first_name, last_name, age, gender, email, contact } = req.body;

  if (!first_name)
    return res.status(400).json({ message: 'First name is required.' });

  if (age && (isNaN(age) || age < 0 || age > 150))
    return res.status(400).json({ message: 'Invalid age.' });

  try {
    const doctorId = await getDoctorId(req.user.id);
    if (!doctorId)
      return res.status(404).json({ message: 'Doctor profile not found.' });

    const { data, error } = await supabaseAdmin
      .from('patients')
      .insert({
        doctor_id: doctorId,
        first_name,
        last_name,
        age: age ? parseInt(age) : null,
        gender,
        email,
        contact,
      })
      .select()
      .single();

    if (error) return res.status(500).json({ message: error.message });

    // Bust the patients list cache so next fetch is fresh
    await redis.del(`patients:${doctorId}`);

    return res.status(201).json(data);

  } catch (err) {
    console.error('[addPatient]', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
};

// ─── Update Patient ───────────────────────────────────────────────────────────
// PUT /api/patients/:id

exports.updatePatient = async (req, res) => {
  const { id } = req.params;
  const { first_name, last_name, age, gender, email, contact } = req.body;

  if (age && (isNaN(age) || age < 0 || age > 150))
    return res.status(400).json({ message: 'Invalid age.' });

  try {
    const doctorId = await getDoctorId(req.user.id);
    if (!doctorId)
      return res.status(404).json({ message: 'Doctor profile not found.' });

    const { data, error } = await supabaseAdmin
      .from('patients')
      .update({
        first_name,
        last_name,
        age: age ? parseInt(age) : null,
        gender,
        email,
        contact,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .eq('doctor_id', doctorId) // ensure ownership
      .select()
      .single();

    if (error || !data)
      return res.status(404).json({ message: 'Patient not found or unauthorized.' });

    // Bust both caches
    await Promise.all([
      redis.del(`patient:${id}`),
      redis.del(`patients:${doctorId}`),
    ]);

    return res.status(200).json(data);

  } catch (err) {
    console.error('[updatePatient]', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
};

// ─── Delete Patient ───────────────────────────────────────────────────────────
// DELETE /api/patients/:id

exports.deletePatient = async (req, res) => {
  const { id } = req.params;

  try {
    const doctorId = await getDoctorId(req.user.id);
    if (!doctorId)
      return res.status(404).json({ message: 'Doctor profile not found.' });

    const { error } = await supabaseAdmin
      .from('patients')
      .delete()
      .eq('id', id)
      .eq('doctor_id', doctorId); // ensure ownership

    if (error)
      return res.status(404).json({ message: 'Patient not found or unauthorized.' });

    // Bust both caches
    await Promise.all([
      redis.del(`patient:${id}`),
      redis.del(`patients:${doctorId}`),
    ]);

    return res.status(200).json({ message: 'Patient deleted successfully.' });

  } catch (err) {
    console.error('[deletePatient]', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
};