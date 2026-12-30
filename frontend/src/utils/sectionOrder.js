// Order of the task lists (sections) in the project table: the ones saved on the
// project first, then lists that exist only on tasks, oldest first. The server sends
// tasks latest-updated first, so that order must not decide where a list sits.
export const orderSections = (savedSections, projectTasks, visibleTasks) => {
  const nameOf = (task) => task.section || "General";
  const createdAt = (task) => (task.createdAt ? new Date(task.createdAt).getTime() : 0);
  const visible = new Set(visibleTasks.map(nameOf));
  const fromTasks = [...projectTasks]
    .sort((a, b) => createdAt(a) - createdAt(b))
    .map(nameOf)
    .filter((name) => visible.has(name));
  const names = Array.from(new Set([...savedSections, ...fromTasks]));
  return names.length ? names : ["General"];
};
