// Client mode - Read-only access to collections
const room = new WebsimSocket();

// Schema definition will be fetched from server
let schema = {};

function createLoadingIndicator() {
  const loading = document.createElement('div');
  loading.className = 'loading';
  loading.innerHTML = `
    <div class="loading-spinner"></div>
    <span>Loading...</span>
  `;
  return loading;
}

// Fetch schema from server mode by subscribing to the models collection directly
async function initializeSchema() {
  // Only get published models from the database
  room.collection('models').filter({ published: true }).subscribe(models => {
    schema = {};
    // Convert models array to schema object
    models.forEach(model => {
      schema[model.name] = model;
    });
    renderApp();
  });
}

function renderCollection(collectionName, schema) {
  const container = document.createElement('div');
  container.className = 'collection';
  
  const title = document.createElement('h2');
  title.textContent = collectionName;
  container.appendChild(title);

  const recordsContainer = document.createElement('div');
  recordsContainer.id = `${collectionName}-records`;
  const loadingIndicator = createLoadingIndicator();
  recordsContainer.appendChild(loadingIndicator);
  container.appendChild(recordsContainer);

  // Subscribe to collection updates
  room.collection(collectionName).subscribe(records => {
    recordsContainer.innerHTML = '';
    
    if (records.length === 0) {
      recordsContainer.innerHTML = '<p>No records found</p>';
      return;
    }

    records.forEach(record => {
      const recordDiv = document.createElement('div');
      recordDiv.className = 'record';
      
      // Display fields based on schema
      Object.keys(schema[collectionName].fields).forEach(field => {
        const value = record[field];
        if (value !== undefined) {
          recordDiv.innerHTML += `<div><strong>${field}:</strong> ${JSON.stringify(value)}</div>`;
        }
      });
      
      recordsContainer.appendChild(recordDiv);
    });
  });

  return container;
}

function renderApp() {
  const app = document.getElementById('app');
  app.innerHTML = '<h1>Client Mode - Read Only</h1>';
  
  if (Object.keys(schema).length === 0) {
    const loadingIndicator = createLoadingIndicator();
    app.appendChild(loadingIndicator);
    return;
  }
  
  // Render each collection defined in schema
  Object.keys(schema).forEach(collectionName => {
    app.appendChild(renderCollection(collectionName, schema));
  });
}

// Initialize schema subscription and render
initializeSchema();