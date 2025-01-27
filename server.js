// Server mode - Full CRUD access to collections
const room = new WebsimSocket();

// Define the schema for our collections
const schema = {
  posts: {
    fields: {
      title: { type: 'string', required: true },
      content: { type: 'string', required: true },
      category: { type: 'string', required: true }
    }
  },
  comments: {
    fields: {
      post_id: { type: 'string', required: true },
      content: { type: 'string', required: true }
    }
  },
  categories: {
    fields: {
      name: { type: 'string', required: true },
      description: { type: 'string', required: true }
    }
  }
};

// Share schema with clients
room.onmessage = (event) => {
  const { type } = event.data;
  if (type === 'getSchema') {
    room.send({
      type: 'schema',
      data: schema
    });
  }
};

function createLoadingIndicator() {
  const loading = document.createElement('div');
  loading.className = 'loading';
  loading.innerHTML = `
    <div class="loading-spinner"></div>
    <span>Loading...</span>
  `;
  return loading;
}

function createForm(collectionName, fields) {
  const form = document.createElement('form');
  form.innerHTML = `<h3>Create ${collectionName}</h3>`;

  Object.entries(fields).forEach(([fieldName, config]) => {
    const input = document.createElement(fieldName === 'content' ? 'textarea' : 'input');
    input.name = fieldName;
    input.placeholder = fieldName;
    input.required = config.required;
    form.appendChild(input);
  });

  const submitBtn = document.createElement('button');
  submitBtn.textContent = 'Create';
  form.appendChild(submitBtn);

  const errorDiv = document.createElement('div');
  errorDiv.className = 'error-message hidden';
  form.appendChild(errorDiv);

  form.onsubmit = async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    const data = Object.fromEntries(formData.entries());
    
    submitBtn.disabled = true;
    submitBtn.textContent = 'Creating...';
    errorDiv.className = 'error-message hidden';
    
    try {
      await room.collection(collectionName).create(data);
      e.target.reset();
    } catch (err) {
      errorDiv.textContent = `Error creating ${collectionName}: ${err.message}`;
      errorDiv.className = 'error-message';
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Create';
    }
  };

  return form;
}

function renderCollection(collectionName, schema) {
  const container = document.createElement('div');
  container.className = 'collection';
  
  const title = document.createElement('h2');
  title.textContent = collectionName;
  container.appendChild(title);

  // Add create form
  container.appendChild(createForm(collectionName, schema[collectionName].fields));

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
          recordDiv.innerHTML += `<div><strong>${field}:</strong> ${value}</div>`;
        }
      });

      // Add delete button with loading state
      const deleteBtn = document.createElement('button');
      deleteBtn.textContent = 'Delete';
      deleteBtn.onclick = async () => {
        deleteBtn.disabled = true;
        deleteBtn.textContent = 'Deleting...';
        try {
          await room.collection(collectionName).delete(record.id);
        } catch (err) {
          console.error(`Error deleting ${collectionName}:`, err);
          deleteBtn.textContent = 'Delete';
          deleteBtn.disabled = false;
        }
      };
      recordDiv.appendChild(deleteBtn);

      recordsContainer.appendChild(recordDiv);
    });
  });

  return container;
}

function renderApp() {
  const app = document.getElementById('app');
  app.innerHTML = '<h1>Server Mode - Full Access</h1>';
  
  // Render each collection defined in schema
  Object.keys(schema).forEach(collectionName => {
    app.appendChild(renderCollection(collectionName, schema));
  });
}

// Initial render
renderApp();