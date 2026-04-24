const API_URL = 'https://jsonplaceholder.typicode.com/todos';
const INITIAL_LIMIT = 20;
const SEARCH_DEBOUNCE_DELAY = 300;

const state = {
  tasks: [],
  filter: 'all',
  searchQuery: '',
  loadingCount: 0,
  nextLocalId: Date.now(),
};

const elements = {
  form: document.querySelector('#task-form'),
  input: document.querySelector('#task-input'),
  addButton: document.querySelector('#add-task-btn'),
  searchInput: document.querySelector('#search-input'),
  filterButtons: document.querySelectorAll('.task-filter'),
  taskList: document.querySelector('#task-list'),
  activeCount: document.querySelector('#active-count'),
  loader: document.querySelector('#loader'),
  errorMessage: document.querySelector('#error-message'),
  emptyState: document.querySelector('#empty-state'),
};

function debounce(func, delay) {
  let timeoutId;

  return function (...args) {
    clearTimeout(timeoutId);
    timeoutId = setTimeout(() => func.apply(this, args), delay);
  };
}

function getFilteredTasks() {
  const search = state.searchQuery.trim().toLowerCase();

  return state.tasks.filter((task) => {
    const matchesFilter =
      state.filter === 'all' ||
      (state.filter === 'active' && !task.completed) ||
      (state.filter === 'completed' && task.completed);

    const matchesSearch = task.title.toLowerCase().includes(search);

    return matchesFilter && matchesSearch;
  });
}

function setError(message = '') {
  elements.errorMessage.textContent = message;
  elements.errorMessage.classList.toggle('is-hidden', !message);
}

function showLoader() {
  state.loadingCount += 1;
  elements.loader.classList.remove('is-hidden');
}

function hideLoader() {
  state.loadingCount = Math.max(0, state.loadingCount - 1);

  if (state.loadingCount === 0) {
    elements.loader.classList.add('is-hidden');
  }
}

function updateActiveCount() {
  const activeTasks = state.tasks.filter((task) => !task.completed).length;
  elements.activeCount.textContent = String(activeTasks);
}

function updateAddButtonState() {
  const hasText = elements.input.value.trim().length > 0;
  elements.addButton.disabled = !hasText;
}

function updateFilterButtons() {
  elements.filterButtons.forEach((button) => {
    const isActive = button.dataset.filter === state.filter;
    button.classList.toggle('is-active', isActive);
    button.setAttribute('aria-pressed', String(isActive));
  });
}

function clearInput() {
  elements.input.value = '';
  updateAddButtonState();
  elements.input.focus();
}

function createTaskElement(task) {
  const li = document.createElement('li');
  li.classList.add('task-item');
  li.dataset.id = String(task.id);

  if (task.completed) {
    li.classList.add('completed');
  }

  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.checked = task.completed;
  checkbox.classList.add('task-checkbox');
  checkbox.setAttribute('aria-label', `Позначити завдання "${task.title}"`);

  const title = document.createElement('span');
  title.textContent = task.title;
  title.classList.add('task-title');

  const deleteButton = document.createElement('button');
  deleteButton.type = 'button';
  deleteButton.textContent = 'Видалити';
  deleteButton.classList.add('task-delete');

  li.append(checkbox, title, deleteButton);

  return li;
}

function renderTasks() {
  const visibleTasks = getFilteredTasks();

  elements.taskList.innerHTML = '';
  elements.taskList.append(
    ...visibleTasks.map((task) => createTaskElement(task))
  );

  const hasVisibleTasks = visibleTasks.length > 0;
  elements.emptyState.classList.toggle('is-hidden', hasVisibleTasks);
  updateActiveCount();
}

function upsertTask(task) {
  const existingIndex = state.tasks.findIndex((item) => item.id === task.id);

  if (existingIndex === -1) {
    state.tasks.unshift(task);
    return;
  }

  state.tasks[existingIndex] = {
    ...state.tasks[existingIndex],
    ...task,
  };
}

async function loadTasks() {
  showLoader();
  setError('');

  try {
    const response = await fetch(`${API_URL}?_limit=${INITIAL_LIMIT}`);

    if (!response.ok) {
      throw new Error(`HTTP error: ${response.status}`);
    }

    const tasks = await response.json();

    state.tasks = tasks.map((task) => ({
      id: task.id,
      title: task.title,
      completed: Boolean(task.completed),
    }));

    renderTasks();
  } catch (error) {
    console.error('Помилка завантаження:', error);
    setError('Не вдалося завантажити завдання. Спробуйте ще раз.');
    elements.emptyState.classList.remove('is-hidden');
    elements.emptyState.textContent = 'Не вдалося завантажити завдання.';
  } finally {
    hideLoader();
  }
}

async function addTask(title) {
  const trimmedTitle = title.trim();

  if (!trimmedTitle) {
    return;
  }

  showLoader();
  setError('');

  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=UTF-8',
      },
      body: JSON.stringify({
        title: trimmedTitle,
        completed: false,
        userId: 1,
      }),
    });

    if (!response.ok) {
      throw new Error(`HTTP error: ${response.status}`);
    }

    const newTask = await response.json();
    const task = {
      id: newTask.id ?? state.nextLocalId++,
      title: newTask.title ?? trimmedTitle,
      completed: Boolean(newTask.completed),
    };

    state.tasks.unshift(task);
    renderTasks();
    clearInput();
  } catch (error) {
    console.error('Помилка створення:', error);
    setError('Не вдалося створити завдання. Спробуйте ще раз.');
  } finally {
    hideLoader();
  }
}

async function toggleTask(id, completed) {
  const taskId = Number(id);

  showLoader();
  setError('');

  try {
    const response = await fetch(`${API_URL}/${taskId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json; charset=UTF-8',
      },
      body: JSON.stringify({ completed }),
    });

    if (!response.ok) {
      throw new Error(`HTTP error: ${response.status}`);
    }

    const updatedTask = await response.json();

    state.tasks = state.tasks.map((task) =>
      task.id === taskId
        ? {
            ...task,
            completed:
              typeof updatedTask.completed === 'boolean'
                ? updatedTask.completed
                : completed,
          }
        : task
    );

    renderTasks();
  } catch (error) {
    console.error('Помилка оновлення:', error);
    setError('Не вдалося оновити завдання. Спробуйте ще раз.');
  } finally {
    hideLoader();
  }
}

async function deleteTask(id) {
  const taskId = Number(id);

  showLoader();
  setError('');

  try {
    const response = await fetch(`${API_URL}/${taskId}`, {
      method: 'DELETE',
    });

    if (!response.ok) {
      throw new Error(`HTTP error: ${response.status}`);
    }

    state.tasks = state.tasks.filter((task) => task.id !== taskId);
    renderTasks();
  } catch (error) {
    console.error('Помилка видалення:', error);
    setError('Не вдалося видалити завдання. Спробуйте ще раз.');
  } finally {
    hideLoader();
  }
}

function handleTaskListInteraction(event) {
  const taskItem = event.target.closest('.task-item');

  if (!taskItem) {
    return;
  }

  const taskId = Number(taskItem.dataset.id);

  if (event.target.classList.contains('task-delete')) {
    deleteTask(taskId);
    return;
  }

  if (event.target.classList.contains('task-checkbox')) {
    toggleTask(taskId, event.target.checked);
  }
}

function handleFilterClick(event) {
  const button = event.target.closest('.task-filter');

  if (!button) {
    return;
  }

  state.filter = button.dataset.filter;
  updateFilterButtons();
  renderTasks();
}

function handleFormSubmit(event) {
  event.preventDefault();
  addTask(elements.input.value);
}

function handleInputChange() {
  updateAddButtonState();
}

function handleInputKeydown(event) {
  if (event.key === 'Escape') {
    clearInput();
    return;
  }

  if (event.key === 'Enter') {
    event.preventDefault();
    addTask(elements.input.value);
  }
}

const handleSearchInput = debounce((event) => {
  state.searchQuery = event.target.value;
  renderTasks();
}, SEARCH_DEBOUNCE_DELAY);

function init() {
  updateFilterButtons();
  updateAddButtonState();
  renderTasks();

  elements.form.addEventListener('submit', handleFormSubmit);
  elements.input.addEventListener('input', handleInputChange);
  elements.input.addEventListener('keydown', handleInputKeydown);
  elements.searchInput.addEventListener('input', handleSearchInput);
  elements.filterButtons.forEach((button) => {
    button.addEventListener('click', handleFilterClick);
  });
  elements.taskList.addEventListener('click', handleTaskListInteraction);

  loadTasks();
}

init();
