const User = require('../models/User');
const Profile = require('../models/Profile');
const Organization = require('../models/Organization');
const { DEFAULT_ORG_ID } = require('../utils/tenant');




// register
exports.register = async (req, res, next) => {
  try {
    const { name, email, password, role, department, location } = req.body;

    // Create user
    const user = await User.create({
      name,
      email,
      password,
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

    // Plain strings only, so a database query cannot be passed off as an email
    if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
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

    // The separate Invoice account is retired: invoicing now lives inside the admin login
    if (user.role === 'invoiceuser') {
      return res.status(403).json({
        success: false,
        message: 'The Invoice login is no longer used. Sign in as admin and open Invoice from the top menu.',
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

    // The super admin belongs to no company
    if (user.role !== 'superadmin') {
      const company = await Organization.findById(user.organization || DEFAULT_ORG_ID).select('status').lean();
      if (company?.status === 'suspended') {
        return res.status(403).json({
          success: false,
          message: 'Your company account is suspended. Please contact support.',
        });
      }
    }

    await sendTokenResponse(user, 200, res);
  } catch (err) {
    res.status(400).json({
      success: false,
      message: err.message,
    });
  }
};

// Sends the sign-in response after registerOrganization has created the account
exports.signInNewUser = (req, res, next) => sendTokenResponse(req.newUser, 201, res).catch(next);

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




// Get token from model, create cookie and send response
const sendTokenResponse = async (user, statusCode, res) => {
  const company = user.role === 'superadmin'
    ? null
    : await Organization.findById(user.organization || DEFAULT_ORG_ID).select('name').lean();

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
          companyName: company?.name || (user.role === 'superadmin' ? '' : 'Kerplunk Media'),
          permissions: user.permissions || {},
          profileImage: user.profile?.profileImage?.url || null,
          profile: user.profile || null,
          // Needed on the client so a disabled water reminder stays off after login
          waterReminder: user.waterReminder || null,
        },
      },
    });
};