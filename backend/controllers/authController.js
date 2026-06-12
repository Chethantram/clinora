const { supabaseAdmin } = require('../config/supabaseAdmin.js');
const redis = require('../config/redis');
const crypto = require('crypto');

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ─── Register ─────────────────────────────────────────────────────────────────
exports.registerDoctor = async (req, res) => {
  const { email, password, fullName, specialization } = req.body;

  if (!email || !password || !fullName || !specialization)
    return res.status(400).json({ message: 'All fields are required.' });

  if (!emailRegex.test(email))
    return res.status(400).json({ message: 'Invalid email address.' });

  if (password.length < 8)
    return res.status(400).json({ message: 'Password must be at least 8 characters.' });

  let userId = null;

  try {
    // Check if email already exists in auth
    const { data: { users } } = await supabaseAdmin.auth.admin.listUsers();
    const emailExists = users.some(u => u.email === email);
    
    if (emailExists) {
      return res.status(409).json({ message: 'This email is already registered.' });
    }

    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: false,
    });

    if (error) {
      const status = error.message.toLowerCase().includes('already') ? 409 : 400;
      return res.status(status).json({ message: error.message });
    }

    userId = data.user.id;

    const { error: doctorError } = await supabaseAdmin
      .from('doctors')
      .insert({ auth_user_id: userId, name: fullName, specialization });

    if (doctorError) {
      console.error('[registerDoctor] Doctor insert error:', doctorError);
      // Try to delete the user
      try {
        await supabaseAdmin.auth.admin.deleteUser(userId);
        console.log(`[registerDoctor] Cleaned up orphaned auth user ${userId}`);
      } catch (deleteErr) {
        console.error(`[registerDoctor] Failed to delete auth user ${userId}:`, deleteErr);
      }
      return res.status(500).json({ message: 'Failed to save doctor profile. Please try again.' });
    }

    // Cache OTP in Redis for 10 minutes
    const otp = crypto.randomInt(100000, 999999).toString();
    await redis.set(`otp:${email}`, otp, 'EX', 600);

    // TODO: send OTP via email
    console.log(`[DEV] OTP for ${email}: ${otp}`);

    return res.status(201).json({ message: 'Registered successfully. Check your email for the OTP.' });

  } catch (err) {
    if (userId) {
      try {
        await supabaseAdmin.auth.admin.deleteUser(userId);
        console.log(`[registerDoctor] Cleaned up auth user ${userId} after exception`);
      } catch (deleteErr) {
        console.error(`[registerDoctor] Failed to cleanup auth user ${userId}:`, deleteErr);
      }
    }
    console.error('[registerDoctor]', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
};

// ─── Login ────────────────────────────────────────────────────────────────────
exports.loginDoctor = async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password)
    return res.status(400).json({ message: 'Email and password are required.' });

  try {
    const { data, error } = await supabaseAdmin.auth.signInWithPassword({ email, password });

    if (error)
      return res.status(401).json({ message: 'Invalid email or password.' });

    // Check if email is verified
    if (!data.user.email_confirmed_at)
      return res.status(403).json({ message: 'Please verify your email before logging in.' });

    const userId = data.user.id;

    // Check Redis for cached doctor profile
    let doctor = null;
    const cachedProfile = await redis.get(`profile:${userId}`);

    if (cachedProfile) {
      // Cache hit — use cached profile
      doctor = JSON.parse(cachedProfile);
    } else {
      // Cache miss — fetch from DB and cache it
      const { data: dbDoctor } = await supabaseAdmin
        .from('doctors')
        .select('id, name, specialization')
        .eq('auth_user_id', userId)
        .single();

      doctor = dbDoctor;

      if (doctor) {
        await redis.set(`profile:${userId}`, JSON.stringify(doctor), 'EX', 300);
      }
    }

    return res.status(200).json({
      message: 'Login successful.',
      token: data.session.access_token,
      user: {
        id: userId,
        email: data.user.email,
        name: doctor?.name ?? null,
        specialization: doctor?.specialization ?? null,
      },
    });

  } catch (err) {
    console.error('[loginDoctor]', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
};

// ─── Verify OTP ───────────────────────────────────────────────────────────────
exports.verifyOtp = async (req, res) => {
  const { email, otp } = req.body;

  if (!email || !otp)
    return res.status(400).json({ message: 'Email and OTP are required.' });

  try {
    // Read OTP from Redis
    const stored = await redis.get(`otp:${email}`);

    if (!stored)
      return res.status(410).json({ message: 'OTP expired. Please request a new one.' });

    // Timing-safe comparison to prevent timing attacks
    if (!crypto.timingSafeEqual(Buffer.from(stored), Buffer.from(otp)))
      return res.status(400).json({ message: 'Invalid OTP.' });

    // Confirm email in Supabase
    const { data: { users } } = await supabaseAdmin.auth.admin.listUsers();
    const user = users.find((u) => u.email === email);

    if (user) {
      await supabaseAdmin.auth.admin.updateUserById(user.id, { email_confirm: true });
    }

    // Delete OTP from Redis immediately after use
    await redis.del(`otp:${email}`);

    return res.status(200).json({ message: 'Email verified. You can now log in.' });

  } catch (err) {
    console.error('[verifyOtp]', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
};

// ─── Resend OTP ───────────────────────────────────────────────────────────────
exports.resendOtp = async (req, res) => {
  const { email } = req.body;

  if (!email)
    return res.status(400).json({ message: 'Email is required.' });

  try {
    // Overwrite any existing OTP with a fresh one
    const otp = crypto.randomInt(100000, 999999).toString();
    await redis.set(`otp:${email}`, otp, 'EX', 600);

    // TODO: send OTP via email
    console.log(`[DEV] Resent OTP for ${email}: ${otp}`);

    return res.status(200).json({ message: 'OTP resent. Please check your email.' });

  } catch (err) {
    console.error('[resendOtp]', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
};

// ─── Forgot Password ──────────────────────────────────────────────────────────
exports.forgotPassword = async (req, res) => {
  const { email } = req.body;

  if (!email)
    return res.status(400).json({ message: 'Email is required.' });

  try {
    await supabaseAdmin.auth.resetPasswordForEmail(email, {
      redirectTo: `${process.env.FRONTEND_URL}/reset-password`,
    });

    // Always 200 — prevents user enumeration
    return res.status(200).json({ message: 'If that email exists, a reset link has been sent.' });

  } catch (err) {
    console.error('[forgotPassword]', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
};

// ─── Reset Password ───────────────────────────────────────────────────────────
exports.resetPassword = async (req, res) => {
  const { accessToken, newPassword } = req.body;

  if (!accessToken || !newPassword)
    return res.status(400).json({ message: 'Token and new password are required.' });

  if (newPassword.length < 8)
    return res.status(400).json({ message: 'Password must be at least 8 characters.' });

  try {
    const { data: { user }, error } = await supabaseAdmin.auth.getUser(accessToken);

    if (error || !user)
      return res.status(401).json({ message: 'Invalid or expired token.' });

    const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(user.id, {
      password: newPassword,
    });

    if (updateError)
      return res.status(400).json({ message: updateError.message });

    // Bust the cached profile so fresh data is fetched on next login
    await redis.del(`profile:${user.id}`);

    return res.status(200).json({ message: 'Password reset successfully.' });

  } catch (err) {
    console.error('[resetPassword]', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
};

// ─── Get Profile ──────────────────────────────────────────────────────────────
exports.getProfile = async (req, res) => {
  const userId = req.user.id;

  try {
    // Check Redis first
    const cached = await redis.get(`profile:${userId}`);

    if (cached) {
      const doctor = JSON.parse(cached);
      return res.status(200).json({
        doctor: { ...doctor, email: req.user.email },
      });
    }

    // Cache miss — fetch from DB
    const { data: doctor, error } = await supabaseAdmin
      .from('doctors')
      .select('id, name, specialization, created_at')
      .eq('auth_user_id', userId)
      .single();

    if (error || !doctor)
      return res.status(404).json({ message: 'Profile not found.' });

    // Cache the profile for 5 minutes
    await redis.set(`profile:${userId}`, JSON.stringify(doctor), 'EX', 300);

    return res.status(200).json({
      doctor: {
        id: doctor.id,
        email: req.user.email,
        name: doctor.name,
        specialization: doctor.specialization,
        createdAt: doctor.created_at,
      },
    });

  } catch (err) {
    console.error('[getProfile]', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
};

// ─── 8. Update Profile ────────────────────────────────────────────────────────
// PUT /api/auth/me  (protected)
// Body: { name, specialization, phone, bio, email }

exports.updateProfile = async (req, res) => {
  const { name, specialization, phone, bio, email } = req.body;

  if (!name || !name.trim())
    return res.status(400).json({ message: 'Name is required.' });

  try {
    const { data: doctor, error } = await supabaseAdmin
      .from('doctors')
      .update({
        name: name.trim(),
        specialization: specialization?.trim() ?? null,
        phone: phone?.trim() ?? null,
        bio: bio?.trim() ?? null,
        email: email?.trim() ?? null,
        updated_at: new Date().toISOString(),
      })
      .eq('auth_user_id', req.user.id)
      .select()
      .single();

    if (error || !doctor)
      return res.status(404).json({ message: 'Doctor profile not found.' });

    // Update email in Supabase Auth if changed
    if (email && email !== req.user.email) {
      const { error: emailError } = await supabaseAdmin.auth.admin.updateUserById(
        req.user.id,
        { email }
      );
      if (emailError)
        return res.status(400).json({ message: 'Failed to update email: ' + emailError.message });
    }

    // Bust profile cache
    await redis.del(`profile:${req.user.id}`);

    return res.status(200).json({
      message: 'Profile updated successfully.',
      doctor: {
        id: doctor.id,
        email: email ?? req.user.email,
        name: doctor.name,
        specialization: doctor.specialization,
        phone: doctor.phone,
        bio: doctor.bio,
        createdAt: doctor.created_at,
      },
    });

  } catch (err) {
    console.error('[updateProfile]', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
};

// ─── Logout ───────────────────────────────────────────────────────────────────
exports.logout = async (req, res) => {
  const token = req.headers.authorization?.split(' ')[1];
  const userId = req.user.id;

  try {
    // Blacklist the token to prevent reuse during its lifetime
    // Calculate TTL from token expiry (typically 3600 seconds from Supabase)
    const ttl = 3600; // 1 hour default
    await Promise.all([
      redis.set(`blacklist:${token}`, '1', 'EX', ttl),  // Add to blacklist
      redis.del(`auth:${token}`),  // Clear cache
      redis.del(`profile:${userId}`),  // Clear profile cache
    ]);

    return res.status(200).json({ message: 'Logged out successfully.' });

  } catch (err) {
    console.error('[logout]', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
};