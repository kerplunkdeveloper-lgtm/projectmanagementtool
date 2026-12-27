import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useLocation, useNavigate } from "react-router-dom";
import { FiEdit2 } from "react-icons/fi";
import { getProfile } from "../../features/profile/profileSlice";
import { Button, Row, Section } from "./ui";

const ROLES = {
  admin: "Admin",
  operationmanager: "Operation Manager",
  humanresource: "Human Resource",
  socialmediamanager: "Social Media Manager",
  team: "Team",
};

const ProfileSection = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { user } = useSelector((s) => s.auth);
  const { profile } = useSelector((s) => s.profile);
  const avatarUrl = profile?.profileImage?.url;

  useEffect(() => {
    dispatch(getProfile());
  }, [dispatch, user]);

  return (
    <Section
      title="Profile"
      description="How you appear to your team."
      action={
        <Button onClick={() => navigate(`/${pathname.split("/")[1]}/profile`)}>
          <FiEdit2 size={13} />
          Edit profile
        </Button>
      }
    >
      <div className="flex items-center gap-4 px-5 py-5">
        {avatarUrl ? (
          <img src={avatarUrl} alt="" className="w-16 h-16 rounded-full object-cover border theme-border shrink-0" />
        ) : (
          <span className="w-16 h-16 rounded-full theme-bg-accent text-white text-xl font-black flex items-center justify-center shrink-0">
            {(user?.name || "U").charAt(0).toUpperCase()}
          </span>
        )}
        <div className="min-w-0">
          <p className="text-base font-black truncate">{user?.name || "User"}</p>
          <p className="text-xs theme-text-secondary truncate select-all">{user?.email}</p>
        </div>
      </div>
      <Row label="Role" hint="Decides what you can see and change.">
        <span className="text-[13px] font-bold">{ROLES[user?.role] || user?.role || "Member"}</span>
      </Row>
      {user?.department && (
        <Row label="Department">
          <span className="text-[13px] font-bold capitalize">{user.department}</span>
        </Row>
      )}
    </Section>
  );
};

export default ProfileSection;
