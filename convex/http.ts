import { httpRouter } from "convex/server";
import { auth } from "./auth";

const http = httpRouter();

// Wires Convex Auth's HTTP endpoints (sign-in/out callbacks).
auth.addHttpRoutes(http);

export default http;
