const TODO_FILE_NAMES = new Set([
  'todo',
  'todos',
  'todolist.txt',
]);
const TODO_FILE_EXTENSION = /.\.(?:todos?|tasks?|taskpaper)$/;

export const isTodoFile = (name: string): boolean => {
  const lowerName = name.toLowerCase();

  return TODO_FILE_NAMES.has(lowerName) || TODO_FILE_EXTENSION.test(lowerName);
};
