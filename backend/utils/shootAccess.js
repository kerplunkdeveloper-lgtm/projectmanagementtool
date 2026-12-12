// Shoot Calendar access rules shared by the shoot controller.
//
// Organisation-wide roles (from the user record):
//   admin / operation manager      -> management: everything
//   social media manager / head    -> manager: schedule, reschedule, assign
//   cinematographer / video dept.  -> read the calendar, production work on assigned shoots
//   explicit manage_shoots / shoot_calendar permissions widen access per action
//
// Per-shoot roles (from the shoot record): creator, SMM, lead cinematographer, crew.

const roleOf = (user) => String(user?.role?.name || user?.role || '').toLowerCase().replace(/[\s_]+/g, '');

const idOf = (value) => {
  if (!value) return '';
  if (typeof value === 'object') return String(value._id || value.id || '');
  return String(value);
};

const isAdminUser = (user) => roleOf(user) === 'admin';
const isOpsUser = (user) => roleOf(user) === 'operationmanager';

const isSmmUser = (user) => {
  const role = roleOf(user);
  const dept = String(user?.department || '').toLowerCase();
  return role === 'socialmediamanager' || role === 'socialmediahead' || dept.includes('social media head');
};

// Social media executives only see shoots of the clients assigned to them.
const isSmExecutiveUser = (user) => {
  if (!user || isAdminUser(user) || isOpsUser(user) || isSmmUser(user)) return false;
  const text = `${user.department || ''} ${user.designation || ''}`.toLowerCase();
  return /social\s*media/.test(text) && /executive/.test(text);
};

// Same rule the calendar has always used for the camera team.
const isCinematographerUser = (user) => {
  if (!user || isAdminUser(user) || isOpsUser(user) || isSmmUser(user)) return false;
  const text = `${user.role || ''} ${user.department || ''} ${user.designation || ''}`.toLowerCase();
  return /cinema|video|camera|shoot/.test(text);
};

const permissionFlag = (user, action) => {
  const perms = user?.permissions || {};
  const check = (value) => value === true || Boolean(value && typeof value === 'object' && value[action]);
  return check(perms.manage_shoots) || check(perms.shoot_calendar);
};

const getShootAccess = (user) => {
  const admin = isAdminUser(user);
  const ops = isOpsUser(user);
  const smm = isSmmUser(user);
  const cinematographer = isCinematographerUser(user);
  const smExecutive = isSmExecutiveUser(user);
  const manager = admin || ops || smm;

  const canRead =
    permissionFlag(user, 'read') ||
    permissionFlag(user, 'write') ||
    permissionFlag(user, 'update') ||
    permissionFlag(user, 'delete');

  return {
    userId: idOf(user),
    admin,
    ops,
    smm,
    cinematographer,
    smExecutive,
    manager,
    management: admin || ops,
    readAll: manager || (!cinematographer && canRead),
    create: manager || permissionFlag(user, 'write'),
    updateAll: manager || permissionFlag(user, 'update'),
    deleteAny: manager || permissionFlag(user, 'delete'),
  };
};

const shootRoles = (shoot, userId) => {
  if (!shoot || !userId) {
    return { lead: false, smm: false, creator: false, crew: false, member: false };
  }
  const lead = idOf(shoot.assignedTo) === userId;
  const smm = idOf(shoot.smm) === userId;
  const creator = idOf(shoot.createdBy) === userId;
  const crew =
    (shoot.shootTeam || []).some((member) => idOf(member) === userId) ||
    (shoot.crew || []).some((entry) => idOf(entry?.user) === userId);
  return { lead, smm, creator, crew, member: lead || smm || creator || crew };
};

// action: view | edit | production | delete
const canOnShoot = (access, shoot, action) => {
  const roles = shootRoles(shoot, access.userId);
  switch (action) {
    case 'view':
      return access.readAll || roles.member;
    case 'edit':
      return access.updateAll || roles.creator || roles.smm;
    case 'production':
      return access.updateAll || roles.creator || roles.smm || roles.lead || roles.crew;
    case 'delete':
      return access.deleteAny || roles.creator;
    default:
      return false;
  }
};

// Mongo filter for shoots the user may see when they cannot read everything.
const memberShootFilter = (userId) => ({
  $or: [
    { assignedTo: userId },
    { shootTeam: userId },
    { createdBy: userId },
    { smm: userId },
    { 'crew.user': userId },
  ],
});

module.exports = {
  idOf,
  roleOf,
  isAdminUser,
  isOpsUser,
  isSmmUser,
  isCinematographerUser,
  isSmExecutiveUser,
  getShootAccess,
  shootRoles,
  canOnShoot,
  memberShootFilter,
};
