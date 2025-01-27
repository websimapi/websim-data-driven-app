// Client mode - Read-only access to collections with record creation capability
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

function createRecordForm(collectionName, model) {
  // Only create form if client record creation is allowed
  if (!model.allowClientRecords) {
    return document.createElement('div'); // Return empty div if not allowed
  }

  const form = document.createElement('form');
  form.className = 'record-form';
  
  form.innerHTML = `
    <h3>Create New Record</h3>
    ${Object.entries(model.fields).map(([fieldName, config]) => `
      <div class="form-group">
        <label>${fieldName}${config.required ? ' *' : ''}</label>
        ${config.type === 'json' 
          ? `<textarea name="${fieldName}" ${config.required ? 'required' : ''}></textarea>`
          : `<input 
              type="${config.type === 'number' ? 'number' : config.type === 'date' ? 'date' : 'text'}"
              name="${fieldName}"
              ${config.required ? 'required' : ''}
            >`
        }
      </div>
    `).join('')}
    <button type="submit">Create Record</button>
  `;

  form.onsubmit = async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    const data = Object.fromEntries(formData.entries());
    
    try {
      await room.collection(collectionName).create(data);
      form.reset();
      showToast('Record created successfully', 'success');
    } catch (err) {
      showToast(`Error: ${err.message}`, 'error');
    }
  };

  return form;
}

function showToast(message, type = 'info') {
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `
    <span>${message}</span>
    <button onclick="this.parentElement.remove()">×</button>
  `;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 3000);
}

function renderCollection(collectionName, schema) {
  const container = document.createElement('div');
  container.className = 'collection';
  
  const title = document.createElement('h2');
  title.textContent = collectionName;
  container.appendChild(title);

  // Only add record creation form if allowed by model settings
  if (schema[collectionName].allowClientRecords) {
    container.appendChild(createRecordForm(collectionName, schema[collectionName]));
  } else {
    const message = document.createElement('p');
    message.className = 'read-only-message';
    message.textContent = 'This collection is read-only';
    container.appendChild(message);
  }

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
  app.innerHTML = '<h1>Client Mode - Interactive</h1>';
  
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