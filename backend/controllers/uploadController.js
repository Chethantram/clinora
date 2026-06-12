const { supabaseAdmin } = require('../config/supabaseAdmin');
const redis = require('../config/redis');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const { createNotification } = require('./notificationController');
require('dotenv').config();

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

// ─── Helper: get doctor id ────────────────────────────────────────────────────

const getDoctorId = async (authUserId) => {
  const { data, error } = await supabaseAdmin
    .from('doctors')
    .select('id')
    .eq('auth_user_id', authUserId)
    .single();
  if (error || !data) return null;
  return data.id;
};

// ─── Helper: hash for audit log ───────────────────────────────────────────────

const hashText = (text) => {
  return require('crypto').createHash('sha256').update(text).digest('hex');
};

// ─── 1. Upload File ───────────────────────────────────────────────────────────
// POST /api/uploads/:patientId
// multipart/form-data: file

exports.uploadFile = async (req, res) => {
  const { patientId } = req.params;

  if (!req.file) {
    console.error('[uploadFile] No file provided');
    return res.status(400).json({ message: 'No file provided.' });
  }

  const { originalname, mimetype, buffer } = req.file;
  console.log(`[uploadFile] Received file: ${originalname}, type: ${mimetype}, size: ${buffer.length}`);

  // Only allow PDF and images
  const allowed = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
  if (!allowed.includes(mimetype)) {
    console.error(`[uploadFile] Invalid mime type: ${mimetype}`);
    return res.status(400).json({ message: 'Only PDF, JPEG, PNG, and WEBP files are allowed.' });
  }

  try {
    const doctorId = await getDoctorId(req.user.id);
    if (!doctorId) {
      console.error(`[uploadFile] Doctor profile not found for user ${req.user.id}`);
      return res.status(404).json({ message: 'Doctor profile not found.' });
    }

    // Verify patient belongs to this doctor
    const { data: patient, error: patientError } = await supabaseAdmin
      .from('patients')
      .select('id')
      .eq('id', patientId)
      .eq('doctor_id', doctorId)
      .single();

    if (patientError || !patient) {
      console.error(`[uploadFile] Patient ${patientId} not found or doesn't belong to doctor ${doctorId}`);
      return res.status(404).json({ message: 'Patient not found.' });
    }

    // Upload to Supabase Storage
    const filePath = `${doctorId}/${patientId}/${Date.now()}_${originalname}`;

    const { error: storageError } = await supabaseAdmin.storage
      .from('medical-documents')
      .upload(filePath, buffer, { contentType: mimetype });

    if (storageError) {
      console.error('[uploadFile] Storage error:', storageError);
      return res.status(500).json({ message: 'File upload to storage failed.' });
    }

    // Save upload record to DB
    const { data: upload, error: uploadError } = await supabaseAdmin
      .from('uploads')
      .insert({
        patient_id: patientId,
        doctor_id: doctorId,
        file_name: originalname,
        file_path: filePath,
        mime_type: mimetype,
      })
      .select()
      .single();

    if (uploadError) {
      console.error('[uploadFile] Database error:', uploadError);
      return res.status(500).json({ message: 'Failed to save upload record.' });
    }

    // Bust uploads cache
    await redis.del(`uploads:${patientId}`);

    console.log(`[uploadFile] Successfully uploaded file: ${originalname} for patient ${patientId}`);
    return res.status(201).json({ message: 'File uploaded successfully.', upload });

  } catch (err) {
    console.error('[uploadFile]', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
};

// ─── 2. Get Uploads for Patient ───────────────────────────────────────────────
// GET /api/uploads/:patientId

exports.getUploads = async (req, res) => {
  const { patientId } = req.params;

  try {
    const doctorId = await getDoctorId(req.user.id);
    if (!doctorId)
      return res.status(404).json({ message: 'Doctor profile not found.' });

    // Check cache
    const cached = await redis.get(`uploads:${patientId}`);
    if (cached) {
      console.log('[Cache] HIT — uploads');
      return res.status(200).json(JSON.parse(cached));
    }

    const { data, error } = await supabaseAdmin
      .from('uploads')
      .select('*')
      .eq('patient_id', patientId)
      .eq('doctor_id', doctorId)
      .order('created_at', { ascending: false });

    if (error) return res.status(500).json({ message: error.message });

    await redis.set(`uploads:${patientId}`, JSON.stringify(data), 'EX', 120);

    return res.status(200).json(data);

  } catch (err) {
    console.error('[getUploads]', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
};

// ─── 3. Get Signed URL for file preview ──────────────────────────────────────
// GET /api/uploads/:patientId/:uploadId/url

exports.getSignedUrl = async (req, res) => {
  const { uploadId } = req.params;

  try {
    const doctorId = await getDoctorId(req.user.id);
    if (!doctorId)
      return res.status(404).json({ message: 'Doctor profile not found.' });

    const { data: upload, error } = await supabaseAdmin
      .from('uploads')
      .select('file_path')
      .eq('id', uploadId)
      .eq('doctor_id', doctorId)
      .single();

    if (error || !upload)
      return res.status(404).json({ message: 'Upload not found.' });

    const { data: signed, error: signError } = await supabaseAdmin.storage
      .from('medical-documents')
      .createSignedUrl(upload.file_path, 60 * 60); // 1 hour expiry

    if (signError)
      return res.status(500).json({ message: 'Failed to generate URL.' });

    return res.status(200).json({ url: signed.signedUrl });

  } catch (err) {
    console.error('[getSignedUrl]', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
};

// ─── 4. Delete Upload ─────────────────────────────────────────────────────────
// DELETE /api/uploads/:patientId/:uploadId

exports.deleteUpload = async (req, res) => {
  const { patientId, uploadId } = req.params;

  try {
    const doctorId = await getDoctorId(req.user.id);
    if (!doctorId)
      return res.status(404).json({ message: 'Doctor profile not found.' });

    const { data: upload, error } = await supabaseAdmin
      .from('uploads')
      .select('file_path')
      .eq('id', uploadId)
      .eq('doctor_id', doctorId)
      .single();

    if (error || !upload)
      return res.status(404).json({ message: 'Upload not found.' });

    // Delete from storage
    await supabaseAdmin.storage
      .from('medical-documents')
      .remove([upload.file_path]);

    // Delete DB record (cascades to extractions and insights)
    await supabaseAdmin.from('uploads').delete().eq('id', uploadId);

    // Bust caches
    await Promise.all([
      redis.del(`uploads:${patientId}`),
      redis.del(`extractions:${uploadId}`),
    ]);

    return res.status(200).json({ message: 'Upload deleted successfully.' });

  } catch (err) {
    console.error('[deleteUpload]', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
};

// ─── 5. Extract text from upload using Claude ─────────────────────────────────
// POST /api/uploads/:patientId/:uploadId/extract

exports.extractFromUpload = async (req, res) => {
  const { patientId, uploadId } = req.params;

  try {
    const doctorId = await getDoctorId(req.user.id);
    if (!doctorId)
      return res.status(404).json({ message: 'Doctor profile not found.' });

    // Check if extraction already exists
    const { data: existing } = await supabaseAdmin
      .from('extractions')
      .select('*')
      .eq('upload_id', uploadId)
      .single();

    if (existing) {
      return res.status(200).json({ message: 'Extraction already exists.', extraction: existing });
    }

    // Get upload record
    const { data: upload, error: uploadError } = await supabaseAdmin
      .from('uploads')
      .select('*')
      .eq('id', uploadId)
      .eq('doctor_id', doctorId)
      .single();

    if (uploadError || !upload)
      return res.status(404).json({ message: 'Upload not found.' });

    // Download file from Supabase Storage
    const { data: fileData, error: downloadError } = await supabaseAdmin.storage
      .from('medical-documents')
      .download(upload.file_path);

    if (downloadError)
      return res.status(500).json({ message: 'Failed to download file for extraction.' });

    const buffer = Buffer.from(await fileData.arrayBuffer());
    const base64 = buffer.toString('base64');

    // Determine media type for Gemini
    const mediaType = upload.mime_type;

    // Send to Gemini for extraction
    const model = genAI.getGenerativeModel({ 
      model: 'gemini-2.5-flash-lite',
      generationConfig: { responseMimeType: "application/json" }
    });

    const prompt = `You are a medical data extraction assistant. Extract all clinically relevant information from this document and return ONLY a JSON object with this structure:
{
  "document_type": "Lab Report | Prescription | Clinical Note | Other",
  "patient_name": "",
  "date": "",
  "doctor_name": "",
  "diagnoses": [],
  "medications": [{ "name": "", "dosage": "", "frequency": "" }],
  "lab_results": [{ "test": "", "value": "", "unit": "", "reference_range": "", "status": "normal|abnormal|critical" }],
  "vitals": { "blood_pressure": "", "heart_rate": "", "temperature": "", "weight": "", "height": "" },
  "notes": ""
}
Return ONLY the JSON.`;

    const result = await model.generateContent([
      prompt,
      {
        inlineData: {
          data: base64,
          mimeType: mediaType
        }
      }
    ]);

    const rawText = result.response.text();

    // Parse structured JSON
    let structuredJson = null;
    try {
      const clean = rawText.replace(/```json|```/g, '').trim();
      structuredJson = JSON.parse(clean);
    } catch {
      console.warn('[extractFromUpload] Could not parse JSON from Gemini response');
    }

    // Save extraction to DB
    const { data: extraction, error: extractionError } = await supabaseAdmin
      .from('extractions')
      .insert({ upload_id: uploadId, raw_text: rawText, structured_json: structuredJson })
      .select()
      .single();

    if (extractionError)
      return res.status(500).json({ message: 'Failed to save extraction.' });

    // Audit log
    await supabaseAdmin.from('audit_logs').insert({
      doctor_id: doctorId,
      patient_id: patientId,
      action_type: 'extraction',
      input_hash: hashText(upload.file_path),
      output_hash: hashText(rawText),
      model_version: 'gemini-2.5-flash-lite',
    });

    // Bust cache
    await redis.del(`extractions:${patientId}`);

    return res.status(201).json({ message: 'Extraction complete.', extraction });

  } catch (err) {
    console.error('[extractFromUpload]', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
};

// ─── 6. Get Extractions for Patient ──────────────────────────────────────────
// GET /api/uploads/:patientId/extractions

exports.getExtractions = async (req, res) => {
  const { patientId } = req.params;

  try {
    const doctorId = await getDoctorId(req.user.id);
    if (!doctorId)
      return res.status(404).json({ message: 'Doctor profile not found.' });

    const cached = await redis.get(`extractions:${patientId}`);
    if (cached) {
      console.log('[Cache] HIT — extractions');
      return res.status(200).json(JSON.parse(cached));
    }

    // Join uploads → extractions for this patient
    const { data, error } = await supabaseAdmin
      .from('extractions')
      .select(`
        *,
        uploads!inner (
          id, file_name, mime_type, created_at,
          patient_id, doctor_id
        )
      `)
      .eq('uploads.patient_id', patientId)
      .eq('uploads.doctor_id', doctorId)
      .order('created_at', { ascending: false });

    if (error) return res.status(500).json({ message: error.message });

    await redis.set(`extractions:${patientId}`, JSON.stringify(data), 'EX', 120);

    return res.status(200).json(data);

  } catch (err) {
    console.error('[getExtractions]', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
};

// ─── 7. Generate AI Insights from Extraction ──────────────────────────────────
// POST /api/uploads/:patientId/:extractionId/insights

exports.generateInsights = async (req, res) => {
  const { patientId, extractionId } = req.params;

  try {
    const doctorId = await getDoctorId(req.user.id);
    if (!doctorId)
      return res.status(404).json({ message: 'Doctor profile not found.' });

    // Check if insight already exists
    const { data: existing } = await supabaseAdmin
      .from('ai_insights')
      .select('*')
      .eq('extraction_id', extractionId)
      .single();

    if (existing) {
      return res.status(200).json({ message: 'Insight already exists.', insight: existing });
    }

    // Get extraction
    const { data: extraction, error: extractionError } = await supabaseAdmin
      .from('extractions')
      .select('*')
      .eq('id', extractionId)
      .single();

    if (extractionError || !extraction)
      return res.status(404).json({ message: 'Extraction not found.' });

    // Get patient info for context
    const { data: patient } = await supabaseAdmin
      .from('patients')
      .select('first_name, last_name, age, gender')
      .eq('id', patientId)
      .single();

    // Send to Gemini for insights
    const model = genAI.getGenerativeModel({ 
      model: 'gemini-2.5-flash-lite',
      generationConfig: { responseMimeType: "application/json" }
    });

    const prompt = `You are a clinical AI assistant. Analyze this medical data for patient ${patient?.first_name} ${patient?.last_name}, Age: ${patient?.age}, Gender: ${patient?.gender}.

Medical Data:
${extraction.raw_text}

Return ONLY a JSON object with this exact structure:
{
  "summary": "2-3 sentence clinical summary",
  "risks": [{ "risk": "", "severity": "low|medium|high|critical", "explanation": "" }],
  "drug_interactions": [{ "drug1": "", "drug2": "", "interaction": "", "severity": "mild|moderate|severe" }],
  "second_opinion": "Clinical recommendations and next steps",
  "confidence_score": 0.0
}
Return ONLY the JSON.`;

    const result = await model.generateContent(prompt);
    const rawText = result.response.text();

    let parsed = null;
    try {
      const clean = rawText.replace(/```json|```/g, '').trim();
      parsed = JSON.parse(clean);
    } catch {
      console.warn('[generateInsights] Could not parse JSON');
    }

    // Save insight
    const { data: insight, error: insightError } = await supabaseAdmin
      .from('ai_insights')
      .insert({
        extraction_id: extractionId,
        doctor_id: doctorId,
        summary: parsed?.summary ?? rawText,
        risks: parsed?.risks ?? null,
        drug_interactions: parsed?.drug_interactions ?? null,
        second_opinion: parsed?.second_opinion ?? null,
        confidence_score: parsed?.confidence_score ?? null,
        model_version: 'gemini-2.5-flash-lite',
      })
      .select()
      .single();

      const hasCriticalRisk = Array.isArray(parsed?.risks) &&
  parsed.risks.some((r) => r.severity === 'critical' || r.severity === 'high');

if (hasCriticalRisk) {
  const { data: patientData } = await supabaseAdmin
    .from('patients')
    .select('first_name, last_name')
    .eq('id', patientId)
    .single();

  const topRisk = parsed.risks.find((r) => r.severity === 'critical' || r.severity === 'high');

  await createNotification({
    doctorId,
    patientId,
    type: 'high_risk_detected',
    title: 'High-Risk Patient Detected',
    message: `AI analysis flagged a ${topRisk.severity} risk for ${patientData?.first_name} ${patientData?.last_name}: ${topRisk.risk}`,
  });
}

    if (insightError)
      return res.status(500).json({ message: 'Failed to save insight.' });

    // Audit log
    await supabaseAdmin.from('audit_logs').insert({
      doctor_id: doctorId,
      patient_id: patientId,
      insight_id: insight.id,
      action_type: 'ai_insight',
      input_hash: hashText(extraction.raw_text),
      output_hash: hashText(rawText),
      model_version: 'gemini-2.5-flash-lite',
    });

    // Bust cache
    await redis.del(`insights:${patientId}`);

    return res.status(201).json({ message: 'Insights generated.', insight });

  } catch (err) {
    console.error('[generateInsights]', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
};

// ─── 8. Get Insights for Patient ─────────────────────────────────────────────
// GET /api/uploads/:patientId/insights

exports.getInsights = async (req, res) => {
  const { patientId } = req.params;

  try {
    const doctorId = await getDoctorId(req.user.id);
    if (!doctorId)
      return res.status(404).json({ message: 'Doctor profile not found.' });

    const cached = await redis.get(`insights:${patientId}`);
    if (cached) {
      console.log('[Cache] HIT — insights');
      return res.status(200).json(JSON.parse(cached));
    }

    const { data, error } = await supabaseAdmin
      .from('ai_insights')
      .select(`
        *,
        extractions!inner (
          id, raw_text, structured_json,
          uploads!inner ( id, file_name, patient_id )
        )
      `)
      .eq('doctor_id', doctorId)
      .eq('extractions.uploads.patient_id', patientId)
      .order('created_at', { ascending: false });

    if (error) return res.status(500).json({ message: error.message });

    await redis.set(`insights:${patientId}`, JSON.stringify(data), 'EX', 120);

    return res.status(200).json(data);

  } catch (err) {
    console.error('[getInsights]', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
};