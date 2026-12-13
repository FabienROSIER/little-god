const app = document.querySelector<HTMLDivElement>('#app');

if (!app) {
  throw new Error('The application root element is missing.');
}

app.textContent = 'Little God';
