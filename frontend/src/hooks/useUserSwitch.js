import { useCallback } from "react";
import { useDispatch, useSelector } from "react-redux";
import toast from "react-hot-toast";
import { impersonateUser, exitImpersonation } from "../features/auth/authSlice";
import { apiSlice } from "../features/api/apiSlice";
import {
  beginSwitchTransition,
  cancelSwitchTransition,
  describeUser,
} from "../components/common/SwitchUserTransition";

// Long enough for the transition overlay to be seen before the page reloads
const MIN_VISIBLE_MS = 900;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export const homePathForUser = (u) => {
  const role = (u?.role || "").toLowerCase();
  const dept = (u?.department || "").toLowerCase();
  if (role === "admin") return "/admin";
  if (role === "operationmanager") return "/operationmanager";
  if (role === "humanresource" || role === "hr") return "/humanresource";
  if (
    role === "socialmediamanager" ||
    role === "socialmediahead" ||
    dept.includes("social media head")
  ) {
    return "/socialmediamanager";
  }
  return "/team";
};

/**
 * Switch to another user / back to the admin with a smooth transition.
 * The final step is a hard reload (clean Redux + sockets for the new account);
 * SwitchUserTransition keeps the overlay up across it.
 */
const useUserSwitch = ({ onStart } = {}) => {
  const dispatch = useDispatch();
  const { user: currentUser, originalAdminUser } = useSelector((s) => s.auth);
  const { users } = useSelector((s) => s.users || {});

  const switchToUser = useCallback(
    async (userId) => {
      const target = (users || []).find((u) => (u._id || u.id) === userId);
      onStart?.();
      beginSwitchTransition({
        mode: "switch",
        from: describeUser(currentUser),
        to: describeUser(target || { name: "user" }),
      });
      const started = Date.now();
      try {
        const result = await dispatch(impersonateUser(userId)).unwrap();
        dispatch(apiSlice.util.resetApiState());
        const next = result?.data?.user;
        await wait(Math.max(0, MIN_VISIBLE_MS - (Date.now() - started)));
        window.location.replace(homePathForUser(next));
      } catch (err) {
        cancelSwitchTransition();
        toast.error(err || "Failed to switch user");
      }
    },
    [dispatch, users, currentUser, onStart],
  );

  const switchBack = useCallback(async () => {
    onStart?.();
    const adminUser = originalAdminUser;
    beginSwitchTransition({
      mode: "back",
      from: describeUser(currentUser),
      to: describeUser(adminUser || { name: "Admin" }),
    });
    const started = Date.now();
    dispatch(exitImpersonation());
    dispatch(apiSlice.util.resetApiState());
    await wait(Math.max(0, MIN_VISIBLE_MS - (Date.now() - started)));
    window.location.replace("/admin");
  }, [dispatch, currentUser, originalAdminUser, onStart]);

  return { switchToUser, switchBack };
};

export default useUserSwitch;
