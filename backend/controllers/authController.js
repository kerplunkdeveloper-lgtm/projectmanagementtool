const User = require('../models/User');
const Profile = require('../models/Profile');




// register
exports.register = async (req, res, next) => {
  try {
    const { name, email, password, role, department, location } = req.body;

    // Create user
    const user = await User.create({
      name,
      email,
      password,
      plainPassword: password,
      role,
      department,
      location,
    });

    // Create profile
    const profile = await Profile.create({
      user: user._id,
    });

    // Update user with profile
    user.profile = profile._id;
    await user.save();

    sendTokenResponse(user, 200, res);
  } catch (err) {
    res.status(400).json({
      success: false,
      message: err.message,
    });
  }
};




// login
exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    // Validate email & password
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide an email and password',
      });
    }

    // Check for user
    const user = await User.findOne({ email }).select('+password');

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials',
      });
    }

    // Check if password matches
    const isMatch = await user.matchPassword(password);

    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials',
      });
    }

    // Auto-sync Social media Head department to socialmediamanager role
    const deptLower = (user.department || '').toLowerCase().trim();
    if (deptLower.includes('social media head')) {
      if (user.role !== 'socialmediamanager') {
        user.role = 'socialmediamanager';
        await User.updateOne({ _id: user._id }, { $set: { role: 'socialmediamanager' } });
      }
    }

    // Check if account is deactivated or relieved
    if (user.employmentStatus === 'relieved' || user.accountStatus === 'inactive') {
      return res.status(403).json({
        success: false,
        message: 'Your account has been deactivated. Please contact your administrator.',
      });
    }

    sendTokenResponse(user, 200, res);
  } catch (err) {
    res.status(400).json({
      success: false,
      message: err.message,
    });
  }
};



//logout 
exports.logout = async (req, res) => {

  res.cookie('token', '', {
    expires: new Date(0),
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
  });

  res.status(200).json({
    success: true,
    message: 'Logged out successfully',
  });
};

// @desc    Impersonate another user
// @route   POST /api/auth/impersonate
// @access  Private/Admin
exports.impersonateUser = async (req, res, next) => {
  try {
    const { userId } = req.body;

    const user = await User.findById(userId).populate('profile');
    if (user && user.department && user.department.toLowerCase().includes('social media head')) {
      if (user.role !== 'socialmediamanager') {
        user.role = 'socialmediamanager';
        await User.updateOne({ _id: user._id }, { $set: { role: 'socialmediamanager' } });
      }
    }
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    sendTokenResponse(user, 200, res);
  } catch (err) {
    res.status(400).json({
      success: false,
      message: err.message,
    });
  }
};




// @desc    Admin opens the Invoice workspace by giving that account's email and password
// @route   POST /api/auth/invoice-login
// @access  Private/Admin
// The admin's own session is kept by the browser (same switch-back as impersonation). Only Invoice accounts work here.
exports.invoiceLogin = async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const bad = () => res.status(401).json({ success: false, message: 'Invalid Invoice account email or password' });
    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Enter the Invoice account email and password' });
    }
    const user = await User.findOne({ email }).select('+password').populate('profile');
    // Same answer for "no such account", "not an Invoice account" and "wrong password"
    if (!user || user.role !== 'invoiceuser' || !(await user.matchPassword(password))) return bad();
    if (user.employmentStatus === 'relieved' || user.accountStatus === 'inactive') {
      return res.status(403).json({ success: false, message: 'This Invoice account is deactivated' });
    }
    sendTokenResponse(user, 200, res);
  } catch (err) {
    res.status(400).json({ success: false, message: 'Could not sign in. Please try again.' });
  }
};

// Get token from model, create cookie and send response
const sendTokenResponse = (user, statusCode, res) => {
  // Create token
  const token = user.getSignedJwtToken();

  const options = {
    expires: new Date(
      Date.now() + process.env.JWT_COOKIE_EXPIRE * 24 * 60 * 60 * 1000
    ),
    httpOnly: true,
  };

  if (process.env.NODE_ENV === 'production') {
    options.secure = true;
  }

  res
    .status(statusCode)
    .cookie('token', token, options)
    .json({
      success: true,
      token,
      data: {
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          role: (user.department && user.department.toLowerCase().includes('social media head')) ? 'socialmediamanager' : user.role,
          department: (user.department && user.department.toLowerCase() === 'social media manager' ? 'Social Media Executive' : user.department),
          location: user.location,
          permissions: user.permissions || {},
          profileImage: user.profile?.profileImage?.url || null,
          profile: user.profile || null,
          // Needed on the client so a disabled water reminder stays off after login
          waterReminder: user.waterReminder || null,
        },
      },
    });
};