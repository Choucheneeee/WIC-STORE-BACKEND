import { Router } from "express";
import {
  getMembers,
  inviteMember,
  deleteMember,
  registerEmployeeFromInvitation,
  getInvitationByToken,
  employeeLogin,
  addMember,
  getEmployeeProfile,
} from "../controllers/member.controller";
import { auth } from "../middleware/auth.middleware";

const router = Router();

// Member management (protected - adminstore only)
router.get("/:storeId/members", auth, getMembers);
router.post("/:storeId/members", auth, addMember);
router.post("/:storeId/members/invite", auth, inviteMember);
router.delete("/:storeId/members/:id", auth, deleteMember);

// Employee profile (protected - employee)
router.get("/employee/me", auth, getEmployeeProfile);

// Public routes (no auth required)
router.get("/invitations/:token", getInvitationByToken);
router.post("/employee/register", registerEmployeeFromInvitation);
router.post("/employee/login", employeeLogin);

export default router;