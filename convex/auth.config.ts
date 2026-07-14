export default {
  providers: [
    {
      // Set automatically for the deployment by `npx @convex-dev/auth`.
      domain: process.env.CONVEX_SITE_URL,
      applicationID: "convex",
    },
  ],
};
