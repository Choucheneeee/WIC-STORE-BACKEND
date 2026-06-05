export type Role = "admin" | "editor" | "viewer";
export type MemberStatus = "pending" | "active" | "inactive";

export interface Invitation {
  id: string;
  storeId: string;
  email: string;
  role: Role;
  token: string;
  status: "pending" | "accepted";
  createdAt: string;
}

export interface Employee {
  id: string;
  storeId: string;
  name: string;
  email: string;
  phone?: string;
  role: Role;
  status: MemberStatus;
  password: string;
  createdAt: string;
}