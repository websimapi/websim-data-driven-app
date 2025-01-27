// Client mode - Read-only access to collections with ability to create records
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

function createRecordForm(modelName, fields) {
  const form = document.createElement('form');
  form.className = 'record-form';
  
  form.innerHTML = `
    <h3>Create New Record</h3>
    ${Object.entries(fields).map(([fieldName, config]) => `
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
      await room.collection(modelName).create(data);
      form.reset();
      showToast('Record created successfully!', 'success');
    } catch (error) {
      showToast('Error creating record: ' + error.message, 'error');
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

  // Add form for creating new records
  const form = createRecordForm(collectionName, schema[collectionName].fields);
  container.appendChild(form);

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

// Add styles specific to the client interface
const styleSheet = document.createElement('style');
styleSheet.textContent = `
  .record-form {
    background: #f8f9fa;
    padding: 20px;
    border-radius: 8px;
    margin-bottom: 20px;
  }

  .form-group {
    margin-bottom: 15px;
  }

  .form-group label {
    display: block;
    margin-bottom: 5px;
    font-weight: 500;
  }

  .form-group input,
  .form-group textarea {
    width: 100%;
    padding: 8px;
    border: 1px solid #ddd;
    border-radius: 4px;
  }

  .form-group textarea {
    min-height: 100px;
    resize: vertical;
  }

  .toast {
    position: fixed;
    bottom: 20px;
    right: 20px;
    padding: 15px 25px;
    background: #333;
    color: white;
    border-radius: 4px;
    display: flex;
    align-items: center;
    gap: 10px;
    animation: slideIn 0.3s ease-out;
    z-index: 1000;
  }

  .toast.success {
    background: #28a745;
  }

  .toast.error {
    background: #dc3545;
  }

  @keyframes slideIn {
    from {
      transform: translateX(100%);
      opacity: 0;
    }
    to {
      transform: translateX(0);
      opacity: 1;
    }
  }
`;
document.head.appendChild(styleSheet);

// Initialize schema subscription and render
initializeSchema();