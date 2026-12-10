export const load = ({
  locals,
  platform,
}: {
  locals: App.Locals;
  platform: App.Platform | undefined;
}) => ({
  user: locals.user,
  isOwner: !!locals.user && locals.user.id === platform?.env.OWNER_GITHUB_ID,
  // The sign-in button only appears once an OAuth app is configured, so no
  // visitor is ever sent to a route that cannot answer.
  signInAvailable: !!platform?.env.GITHUB_CLIENT_ID,
});
