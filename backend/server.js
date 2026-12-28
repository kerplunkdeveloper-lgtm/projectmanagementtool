// Must come before anything that loads a model
const tenant = require('./utils/tenant');
const express = require('express');
const dotenv = require('dotenv');
const cookieParser = require('cookie-parser');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const connectDB = require('./config/db');
const users = require('./routes/userRoutes');
const templateRoutes = require('./routes/templateRoutes');

// Load env vars
dotenv.config();

// Ensure water reminder mascot asset exists
try {
  const fs = require('fs');
  const path = require('path');
  const targetDir = path.resolve(__dirname, '../frontend/public/assets');
  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }
  const srcImg = 'C:\\Users\\Admin\\.gemini\\antigravity-ide\\brain\\713e9a4f-d51d-42cd-8a2d-122063c86510\\water_reminder_mascot_1792998319588.jpg';
  const destImg = path.join(targetDir, 'water-reminder.png');
  const srcAssetsDir = path.resolve(__dirname, '../frontend/src/assets');
  const destSrcImg = path.join(srcAssetsDir, 'water-reminder.png');
  if (fs.existsSync(srcImg)) {
    fs.copyFileSync(srcImg, destImg);
    if (fs.existsSync(srcAssetsDir)) {
      fs.copyFileSync(srcImg, destSrcImg);
    }
    console.log('[Assets] Copied water-reminder.png successfully to public and src assets!');
  }
  const srcRef = 'C:\\Users\\Admin\\.gemini\\antigravity-ide\\brain\\713e9a4f-d51d-42cd-8a2d-122063c86510\\.user_uploaded\\media_1792998117168.png';
  const destRef = path.join(targetDir, 'water-reminder-toast-ref.png');
  if (fs.existsSync(srcRef)) {
    fs.copyFileSync(srcRef, destRef);
  }
} catch (e) {
  console.error('[Assets] Error preparing assets:', e);
}

// Connect to database
connectDB().then(() => {
  // Repair any tasks missing the createdBy field
  const repairTasksCreatedBy = async () => {
    try {
      const Task = require('./models/Task');
      const Project = require('./models/Project');
      const User = require('./models/User');

      const tasksToRepair = await Task.find({ 
        $or: [
          { createdBy: null }, 
          { createdBy: { $exists: false } }
        ] 
      });
      
      if (tasksToRepair.length > 0) {
        console.log(`[Database Repair] Found ${tasksToRepair.length} tasks without createdBy. Repairing...`);
        const fallbackAdmin = await User.findOne({ role: 'admin' });
        const fallbackAdminId = fallbackAdmin ? fallbackAdmin._id : null;

        for (const task of tasksToRepair) {
          let newCreatorId = null;
          
          if (task.project) {
            const project = await Project.findById(task.project);
            if (project && project.createdBy) {
              newCreatorId = project.createdBy;
            }
          }
          
          if (!newCreatorId && task.assignedTo) {
            newCreatorId = task.assignedTo;
          }

          if (!newCreatorId) {
            newCreatorId = fallbackAdminId;
          }

          if (newCreatorId) {
            task.createdBy = newCreatorId;
            await task.save();
          }
        }
        console.log(`[Database Repair] Successfully repaired ${tasksToRepair.length} tasks.`);
      }
    } catch (err) {
      console.error('[Database Repair] Error repairing tasks createdBy:', err);
    }
  };
  require('./controllers/organizationController').ensureDefaultOrganization()
    .then(() => tenant.forEachOrg(repairTasksCreatedBy))
    .catch((err) => console.error('[Startup] company setup failed:', err.message));

  // Ensure Social media Head users have role socialmediamanager
  const repairSocialMediaHeadRoles = async () => {
    try {
      const User = require('./models/User');
      const resUsers = await User.updateMany(
        { 
          department: { $regex: /social media head/i },
          role: { $ne: 'socialmediamanager' }
        },
        { $set: { role: 'socialmediamanager' } }
      );
      if (resUsers.modifiedCount > 0) {
        console.log(`[Database Repair] Updated ${resUsers.modifiedCount} Social media Head users to role socialmediamanager.`);
      }
    } catch (err) {
      console.error('[Database Repair] Error updating Social media Head roles:', err);
    }
  };
  repairSocialMediaHeadRoles();

  // Normalize task statuses on startup
  const normalizeTaskStatuses = async () => {
    try {
      const Task = require('./models/Task');
      const resTasks = await Task.updateMany(
        { status: { $in: ["IN-REVIEW", "IN-Review", "in-review"] } },
        { $set: { status: "In Review" } }
      );
      if (resTasks.modifiedCount > 0) {
        console.log(`[Database Repair] Normalized status for ${resTasks.modifiedCount} tasks.`);
      }

      const resSubtasks = await Task.updateMany(
        { "subtasks.status": { $in: ["IN-REVIEW", "IN-Review", "in-review"] } },
        { $set: { "subtasks.$[elem].status": "In Review" } },
        { arrayFilters: [{ "elem.status": { $in: ["IN-REVIEW", "IN-Review", "in-review"] } }] }
      );
      if (resSubtasks.modifiedCount > 0) {
        console.log(`[Database Repair] Normalized status for ${resSubtasks.modifiedCount} subtasks.`);
      }
    } catch (err) {
      console.error('[Database Repair] Error normalizing task statuses:', err);
    }
  };
  // Reset any stale 'online' / 'away' statuses to 'offline' on server startup
  const resetStalePresenceOnStartup = async () => {
    try {
      const User = require('./models/User');
      const res = await User.updateMany(
        { presenceStatus: { $in: ['online', 'away'] } },
        { $set: { presenceStatus: 'offline', lastSeen: new Date() } }
      );
      if (res.modifiedCount > 0) {
        console.log(`[Database Startup] Reset ${res.modifiedCount} stale online users to offline.`);
      }
    } catch (err) {
      console.error('[Database Startup] Error resetting stale presence:', err);
    }
  };
  resetStalePresenceOnStartup();
});

const app = express();
app.set('trust proxy', 1); // Trust reverse proxy (e.g. Nginx, Cloudflare) so req.ip is real client IP

// Gzip API responses (large JSON lists like /api/tasks shrink ~80-90%)
app.use(require('compression')());

// Body parser with high limit for image uploads & content calendar bulk import
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Cookie parser
app.use(cookieParser());


const rawOrigins = [
  "http://localhost:5173",
  "http://localhost:5174",
  "http://localhost:3000",
  "http://localhost:5001",
  "https://demotask-seven.vercel.app",
  "https://tasks.kerplunkmedia.com",
  "http://tasks.kerplunkmedia.com",
  "https://www.tasks.kerplunkmedia.com",
  "https://gosorted.app/",
  "http://www.tasks.kerplunkmedia.com",
  process.env.FRONTEND_URL,
  process.env.FRONTEND_URL ? process.env.FRONTEND_URL.replace(/\/+$/, "") : null,
].filter(Boolean);

const allowedOrigins = [...new Set(rawOrigins)];

app.use(cors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    const cleanOrigin = origin.replace(/\/+$/, "");
    if (
      allowedOrigins.includes(cleanOrigin) ||
      cleanOrigin.endsWith(".kerplunkmedia.com") ||
      cleanOrigin.endsWith(".vercel.app") ||
      cleanOrigin.includes("localhost") ||
      process.env.NODE_ENV !== "production"
    ) {
      return callback(null, true);
    }
    return callback(null, true);
  },
  credentials: true,
}));

// Set security headers
app.use(helmet());

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: process.env.NODE_ENV === "development" ? 500000 : 50000, // 50000 requests per 15 min per IP in production
  standardHeaders: true,   // Return rate limit info in the `RateLimit-*` headers
  legacyHeaders: false,    // Disable the `X-RateLimit-*` headers
  skipSuccessfulRequests: false, // Count all requests
  skip: (req) => req.method === "OPTIONS",

  handler: (req, res) => {
    console.log("RATE LIMIT HIT =>", req.originalUrl, "IP:", req.ip);

    res.status(429).json({
      success: false,
      message: "Too many requests",
    });
  },
});

app.use(limiter);

// Route files
const auth = require('./routes/authRoutes');
const profiles = require('./routes/profileRoutes');

const clientRoutes = require(
  "./routes/clientRoutes"
);
const eodReports = require('./routes/eodReportRoutes');
const designerEodReports = require('./routes/designerEodReportRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const businessProjectRoutes = require("./routes/businessProjectRoutes");
const overheadRoutes = require("./routes/overheadRoutes");
const projectRoutes = require("./routes/projectRoutes");
const taskRoutes = require("./routes/taskRoutes");
const messageRoutes = require("./routes/messageRoutes");
const portfolioRoutes = require("./routes/portfolioRoutes");
const goalRoutes = require("./routes/goalRoutes");
const stickyNoteRoutes = require("./routes/stickyNoteRoutes");
const settingsRoutes = require("./routes/settingsRoutes");
const socialAccountRoutes = require("./routes/socialAccountRoutes");
const influencerRoutes = require("./routes/influencerRoutes");
const clientCallRoutes = require("./routes/clientCallRoutes");
const shootRoutes = require("./routes/shoot.routes");
const momRoutes = require("./routes/momRoutes");

const calendarEventRoutes = require("./routes/calendarEventRoutes");
const socialmediaTaskCalendorRoutes = require("./routes/socialmediaTaskCalendorRoutes");
const hrTaskRoutes = require("./routes/hrTaskRoutes");
const hrDailyScheduleRoutes = require("./routes/hrDailyScheduleRoutes");
const hrPeriodChecklistRoutes = require("./routes/hrPeriodChecklistRoutes");
const candidateRoutes = require("./routes/candidateRoutes");
const interviewFeedbackRoutes = require("./routes/interviewFeedbackRoutes");



app.get("/", (req, res) => {
  res.send("Sorted Task Website - Backend API Website Url :) ");
});

app.get("/health", (req, res) => {
  res.status(200).json({
    success: true,
    status: "UP",
    uptime: process.uptime(),
    timestamp: new Date(),
    message: "Server is healthy",
  });
});

app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    status: "UP",
    uptime: process.uptime(),
    timestamp: new Date(),
    message: "Server is healthy",
  });
});


// Public endpoints (the QR forms) act for Kerplunk Media; signing in switches to the user's company.
// Sign-in, registration and the super admin work across companies.
app.use((req, res, next) =>
  /^\/api\/(auth|superadmin)(\/|$)/.test(req.path) ? next() : tenant.run(tenant.DEFAULT_ORG_ID, next));

// Mount routers
app.use('/api/superadmin', require('./routes/superAdminRoutes'));
app.use('/api/organization', require('./routes/organizationRoutes'));
app.use('/api/auth', auth);
// Before /api/users, so it is not read as /api/users/:id
app.use('/api/users/freelancers', require('./routes/freelancerRoutes'));
app.use('/api/users', users);
app.use('/api/profile', profiles);

app.use('/api/clients', clientRoutes);
app.use('/api/templates', templateRoutes);
app.use('/api/eod-reports', eodReports);
app.use('/api/designer-eod-reports', designerEodReports);
app.use('/api/notifications', notificationRoutes);
app.use('/api/business-projects', businessProjectRoutes);
app.use('/api/overheads', overheadRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/hr-tasks', hrTaskRoutes);
app.use("/api/hr-daily-schedule", hrDailyScheduleRoutes);
app.use("/api/hr-period-checklist", hrPeriodChecklistRoutes);
app.use("/api/candidates", candidateRoutes);
app.use("/api/interview-feedback", interviewFeedbackRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/portfolios', portfolioRoutes);
app.use('/api/goals', goalRoutes);
app.use('/api/stickynotes', stickyNoteRoutes);
app.use('/api/habits', require('./routes/habitRoutes'));
app.use('/api/announcements', require('./routes/announcementRoutes'));
app.use('/api/settings', settingsRoutes);
app.use('/api/social-accounts', socialAccountRoutes);
app.use('/api/influencers', influencerRoutes);
app.use('/api/client-calls', clientCallRoutes);
app.use('/api/shoot-calendar', shootRoutes);
app.use('/api/moms', momRoutes);

app.use('/api/calendar-events', calendarEventRoutes);
app.use('/api/socialmedia-task-calendar', socialmediaTaskCalendorRoutes);
app.use('/api/socialmedia-task-calendor', socialmediaTaskCalendorRoutes);
app.use('/api/social-media-tasks', socialmediaTaskCalendorRoutes);
app.use('/api/content-calendar-submissions', require('./routes/contentCalendarSubmissionRoutes'));
app.use('/api/leads', require('./routes/leadRoutes'));
app.use('/api/followups', require('./routes/followUpRoutes'));
app.use('/api/quality', require('./routes/qualityRoutes'));
app.use('/api/seo', require('./routes/seoRoutes'));
app.use('/api/resources', require('./routes/resourceRoutes'));
app.use('/api/invoice', require('./routes/invoiceRoutes'));
app.use('/api/rooms', require('./routes/roomRoutes'));





const PORT = process.env.PORT || 5001;


const server = require('http').createServer(app);

const io = require('socket.io')(server, {
  cors: {
    origin: true,
    credentials: true,
  },
  transports: ['websocket', 'polling'],
  pingTimeout: 60000,
  pingInterval: 25000,
});

tenant.scopeSocket(io);
app.set('io', io);
require('./utils/resourceReminder').start(io);

// Keep track of active calls in memory
const activeCalls = {};

// Keep track of online users and presence state
const onlineUsers = {}; // userId -> Array of socketId
const socketToUser = {}; // socketId -> userId
const userPresence = {}; // userId -> { status: 'online' | 'offline', lastSeen: Date }

app.set('onlineUsers', onlineUsers);
app.set('userPresence', userPresence);

// Lazy require for models in socket event handlers
const Message = require('./models/Message');
const ChatRoom = require('./models/ChatRoom');
const User = require('./models/User');
const { handlePresenceChange } = require('./utils/presenceService');

// userId -> company, so presence lists never cross companies
const userOrg = {};
const onlineIn = (orgId) => Object.keys(onlineUsers).filter((id) => userOrg[id] === orgId);
const presenceIn = (orgId) =>
  Object.fromEntries(Object.entries(userPresence).filter(([id]) => userOrg[id] === orgId));
const broadcastOnline = () => {
  const orgId = tenant.current();
  if (orgId) io.emit('online_users_list', onlineIn(orgId));
};

// Socket.io connection logic
io.use(require('./utils/socketAuth'));

io.on('connection', (socket) => {
  console.log('User connected:', socket.id);

  const { orgId } = socket.data;
  userOrg[socket.data.userId] = orgId;
  // Private rooms come from the sign-in token, never from event data
  socket.join([socket.data.userId, `org:${orgId}`, `group_chat:${orgId}`]);
  // Every event is handled inside the user's company
  socket.use((packet, next) => tenant.run(orgId, next));

  // Sorted Rooms: JWT-authenticated real-time channel for shared notes
  require('./utils/roomSocket').attachRoomSocket(io, socket);

  socket.on('join', async (data) => {
    // Any user id the client sends is ignored: the token already says who this is
    const userIdStr = socket.data.userId;
    const isImpersonating = Boolean(data?.isImpersonating);
    socket.isImpersonating = isImpersonating;
    socketToUser[socket.id] = userIdStr;
    console.log(`User ${userIdStr} joined (isImpersonating: ${isImpersonating})`);
    
    // Track online presence ONLY if user actually self-logged in (not admin impersonating)
    if (!isImpersonating) {
      if (!onlineUsers[userIdStr]) {
        onlineUsers[userIdStr] = [];
      }
      if (!onlineUsers[userIdStr].includes(socket.id)) {
        onlineUsers[userIdStr].push(socket.id);
      }

      userPresence[userIdStr] = {
        status: 'online',
        lastSeen: new Date(),
      };
      
      // Notify through presence service to handle auto-resuming tasks
      await handlePresenceChange(io, userIdStr, 'online');

      // Broadcast the list of currently online userIds to everyone
      broadcastOnline();
    }

    // Send complete presence state to the newly joined socket
    socket.emit('presence_state', presenceIn(socket.data.orgId));
    socket.emit('online_users_list', onlineIn(socket.data.orgId));

  });

  socket.on('heartbeat', async (data) => {
    const lastActivityAt = data?.lastActivityAt;
    const status = ['online', 'away', 'offline'].includes(data?.status) ? data.status : undefined;
    // If admin is impersonating, do not alter target user's presence via heartbeat
    if (socket.isImpersonating) return;
    const userId = socketToUser[socket.id];
    if (!userId) return;

    const previousStatus = userPresence[userId]?.status;

    if (userPresence[userId]) {
      userPresence[userId].lastSeen = new Date();
      if (status) {
        userPresence[userId].status = status;
      }
    }

    // Ensure socket is tracked in onlineUsers
    if (!onlineUsers[userId]) {
      onlineUsers[userId] = [];
    }
    if (!onlineUsers[userId].includes(socket.id)) {
      onlineUsers[userId].push(socket.id);
    }

    // Only broadcast full presence change if the status actually changed
    if (status && status !== previousStatus) {
      await handlePresenceChange(io, userId, status, lastActivityAt ? new Date(lastActivityAt) : new Date());
      broadcastOnline();
    } else {
      // Quietly update lastSeen without triggering full socket broadcast storms
      try {
        await User.findByIdAndUpdate(userId, {
          $set: { lastSeen: new Date(), lastActivityAt: new Date() },
        });
      } catch (err) {
        // silent
      }
    }
  });

  // Real-Time Group Message Read Receipts (Seen By)
  socket.on('message:seen', async (data) => {
    try {
      const { messageIds, chatRoom } = data || {};
      const userId = socketToUser[socket.id];
      // chatRoom must be a plain string: an object here would run as a database query operator
      if (!userId || !Array.isArray(messageIds) || messageIds.length === 0 || typeof chatRoom !== "string" || !chatRoom) {
        return;
      }

      // If custom group room, verify user is a member (members are reused for the emit below)
      let customRoom = null;
      if (chatRoom !== "group" && chatRoom !== "direct") {
        customRoom = await ChatRoom.findById(chatRoom).select('members').lean();
        if (!customRoom) return;
        const isMember = customRoom.members.some((m) => m.toString() === userId.toString());
        if (!isMember) return;
      }

      const seenAt = new Date();
      // Direct messages belong to their two participants only
      const mine = chatRoom === "direct" ? { $or: [{ sender: userId }, { recipient: userId }] } : {};

      // Atomic update of messages to prevent duplicates in seenBy
      const updateResult = await Message.updateMany(
        {
          _id: { $in: messageIds },
          chatRoom: chatRoom,
          'seenBy.userId': { $ne: userId },
          ...mine,
        },
        {
          $addToSet: {
            seenBy: {
              userId: userId,
              seenAt: seenAt,
            }
          }
        }
      );

      if (updateResult.modifiedCount > 0) {
        // Fetch viewer's display info (receipts only show name, role and avatar)
        const viewer = await User.findById(userId)
          .select('name role profile')
          .populate({ path: 'profile', select: 'profileImage' })
          .lean();

        const seenPayload = {
          messageIds,
          chatRoom,
          userId,
          seenAt,
          user: {
            _id: viewer?._id || userId,
            name: viewer?.name || 'User',
            role: viewer?.role || 'team',
            profile: viewer?.profile || null,
          }
        };

        if (chatRoom === 'group') {
          io.to('group_chat').emit('message:seen:update', seenPayload);
        } else if (chatRoom !== 'direct') {
          customRoom.members.forEach((memberId) => {
            io.to(memberId.toString()).emit('message:seen:update', seenPayload);
          });
        } else {
          // It's a direct message, notify both sender and recipient
          const msg = await Message.findOne({ _id: { $in: messageIds }, chatRoom, ...mine }).select('sender recipient').lean();
          if (msg && msg.sender && msg.recipient) {
            io.to(msg.sender.toString()).emit('message:seen:update', seenPayload);
            io.to(msg.recipient.toString()).emit('message:seen:update', seenPayload);
          }
        }
      }
    } catch (err) {
      console.error('[Socket message:seen Error]:', err);
    }
  });

  // WebRTC Signaling Events for Video/Audio Meetings
  // Prefixed, so a room id chosen by the client can never be a user's or a company's private room
  const callRoom = (roomId) => (typeof roomId === 'string' && roomId ? `call:${orgId}:${roomId}` : null);

  socket.on('join-call-room', (data) => {
    const { roomId, userAvatar, hasVideo } = data || {};
    const room = callRoom(roomId);
    if (!room) return;
    const { userId, userName } = socket.data;
    socket.join(room);
    if (!activeCalls[room]) {
      activeCalls[room] = [];
    }
    // Prevent duplicate entries for the same socket connection
    activeCalls[room] = activeCalls[room].filter(u => u.socketId !== socket.id);
    activeCalls[room].push({ socketId: socket.id, userId, userName, userAvatar, hasVideo });
    
    console.log(`Socket ${socket.id} (${userName}) joined call room ${room}`);
    
    // Send list of existing users to the newly joined user
    const otherUsers = activeCalls[room].filter(u => u.socketId !== socket.id);
    socket.emit('all-call-users', otherUsers);
    
    // Notify existing users in the room
    socket.to(room).emit('call-user-joined', {
      socketId: socket.id,
      userId,
      userName,
      userAvatar,
      hasVideo
    });
  });

  socket.on('call-send-signal', (data) => {
    const { targetSocketId, signal } = data || {};
    // Signals only pass between two people who are in the same call
    const together = Object.values(activeCalls).some((people) =>
      people.some((u) => u.socketId === socket.id) && people.some((u) => u.socketId === targetSocketId));
    if (!together) return;
    io.to(targetSocketId).emit('call-signal-received', {
      senderSocketId: socket.id,
      signal
    });
  });

  socket.on('leave-call-room', (data) => {
    const room = callRoom(data?.roomId);
    if (!room) return;
    socket.leave(room);
    if (activeCalls[room]) {
      activeCalls[room] = activeCalls[room].filter(u => u.socketId !== socket.id);
      if (activeCalls[room].length === 0) {
        delete activeCalls[room];
      } else {
        io.to(room).emit('call-user-left', { socketId: socket.id });
      }
    }
    console.log(`Socket ${socket.id} left call room ${room}`);
  });

  const onDisconnect = async () => {
    console.log('User disconnected:', socket.id);
    
    // Remove from online tracking
    const userId = socketToUser[socket.id];
    const wasImpersonating = Boolean(socket.isImpersonating);

    if (userId) {
      delete socketToUser[socket.id];

      // Only alter presence if this socket was a real user self-login
      if (!wasImpersonating && onlineUsers[userId]) {
        onlineUsers[userId] = onlineUsers[userId].filter(id => id !== socket.id && io.sockets.sockets.has(id));
        if (onlineUsers[userId].length === 0) {
          delete onlineUsers[userId];
          
          // Mark offline with lastSeen
          const lastSeenDate = new Date();
          userPresence[userId] = {
            status: 'offline',
            lastSeen: lastSeenDate,
          };

          await handlePresenceChange(io, userId, 'offline', lastSeenDate);
        }
        // Broadcast updated online list
        broadcastOnline();
      }
    }

    // Cleanup any active calls this socket was a part of
    for (const roomId in activeCalls) {
      const userIndex = activeCalls[roomId].findIndex(u => u.socketId === socket.id);
      if (userIndex !== -1) {
        activeCalls[roomId].splice(userIndex, 1);
        io.to(roomId).emit('call-user-left', { socketId: socket.id });
        if (activeCalls[roomId].length === 0) {
          delete activeCalls[roomId];
        }
      }
    }
  };
  socket.on('disconnect', () => tenant.run(orgId, onDisconnect));
});

// Make io accessible to our routers
app.set('io', io);

// Start office hours auto-pause scheduler
const { startOfficeHoursScheduler } = require("./utils/officeHoursScheduler");
startOfficeHoursScheduler(app);

// Start MOM overdue scheduler
const { startMomScheduler } = require("./utils/momScheduler");
startMomScheduler(app);

// Start HR Task due soon scheduler
const { startHrTaskScheduler } = require("./utils/hrTaskScheduler");
startHrTaskScheduler(app);

// Start Sorted Rooms cleanup (deletes expired/ended rooms and their stored files)
const { startRoomCleanupScheduler } = require("./utils/roomCleanupScheduler");
startRoomCleanupScheduler(app);

const { startAnnouncementScheduler } = require("./utils/announcementScheduler");
startAnnouncementScheduler(app);

// SEO daily alert check (deadlines, commitments, reports, critical issues…) — de-duplicated per person
const { startSeoNotificationScheduler } = require("./utils/seoNotificationScheduler");
startSeoNotificationScheduler(app);

// Global error handler
app.use((err, req, res, next) => {
  console.error("GLOBAL ERROR HANDLER CAUGHT:", err);
  require('fs').writeFileSync('global_error.txt', err.stack || err.message || "Unknown error");
  res.status(500).json({
    success: false,
    message: err.message || "Server Error from Middleware",
  });
});

server.listen(PORT, () => {
  console.log(` 🫡Server running in ${process.env.NODE_ENV} mode on port ${PORT}`);
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (err, promise) => {
  console.log(`Error: ${err.message}`);
  // Close server & exit process
  server.close(() => process.exit(1));
});
// Nodemon trigger - reload config and models 2