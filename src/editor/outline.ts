import type { Command, EditorView } from '../../vendor/libraries.js';
import { analysis } from './analysis.ts';
import { goToLine } from './reveal.ts';

type ProjectType = {
  name: string;
  indent: number;
  line: number;
};

const getProjects = (view: EditorView): ProjectType[] =>
  view.state.field(analysis).lines.flatMap(({
    projectName,
    indent,
  }, index) =>
    projectName === null
      ? []
      : [
          {
            name: projectName,
            indent,
            line: index + 1,
          },
        ]);

export const openOutline: Command = (view) => {
  const projects = getProjects(view);
  const dialog = document.createElement('dialog');
  const input = document.createElement('input');
  const list = document.createElement('ul');

  let shown = projects;
  let activeIndex = 0;

  const goTo = (project: ProjectType | undefined): void => {
    dialog.close();

    if (project) {
      goToLine(view, project.line);
    }
  };

  const markActive = (): void => {
    for (const [
      index,
      item,
    ] of [
        ...list.children,
      ].entries()) {
      item.ariaSelected = String(index === activeIndex);
    }

    const active = list.children[activeIndex];

    active?.scrollIntoView({
      block: 'nearest',
    });
    input.setAttribute('aria-activedescendant', active?.id ?? '');
  };

  const render = (): void => {
    const query = input.value.trim().toLowerCase();

    shown = projects.filter(({
      name,
    }) => name.toLowerCase().includes(query));
    activeIndex = Math.max(0, Math.min(activeIndex, shown.length - 1));

    list.replaceChildren(
      ...shown.map((project, index) => {
        const item = document.createElement('li');

        item.id = `todo-project-${project.line}`;
        item.role = 'option';
        item.textContent = project.name;
        item.style.paddingInlineStart = `${query ? 1 : 1 + project.indent}ch`;
        item.addEventListener('click', () => goTo(project));

        item.addEventListener('mousemove', () => {
          if (activeIndex === index) {
            return;
          }

          activeIndex = index;
          markActive();
        });

        return item;
      }),
    );

    if (shown.length === 0) {
      const empty = document.createElement('li');

      empty.className = 'todo-outline-empty';
      empty.textContent = projects.length > 0 ? 'No project matches' : 'A line that ends with ":" is a project';
      list.append(empty);
    }

    markActive();
  };

  dialog.className = 'todo-outline';
  dialog.ariaLabel = 'Go to project';
  list.id = 'todo-outline-list';
  list.role = 'listbox';
  input.type = 'text';
  input.placeholder = 'Go to project';
  input.role = 'combobox';
  input.ariaLabel = 'Go to project';
  input.ariaExpanded = 'true';
  input.setAttribute('aria-controls', list.id);

  input.addEventListener('input', () => {
    activeIndex = 0;
    render();
  });

  input.addEventListener('keydown', (event) => {
    const step = {
      ArrowDown: 1,
      ArrowUp: -1,
    }[event.key];

    if (event.key === 'Enter') {
      goTo(shown[activeIndex]);
    } else if (step) {
      activeIndex = (activeIndex + step + shown.length) % Math.max(1, shown.length);
    } else {
      return;
    }

    event.preventDefault();
    render();
  });

  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) {
      dialog.close();
    }
  });

  dialog.addEventListener('close', () => {
    dialog.remove();
    view.focus();
  });

  dialog.append(input, list);
  document.body.append(dialog);
  dialog.showModal();
  render();

  return true;
};
