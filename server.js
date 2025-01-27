// Server mode - Enhanced Admin Panel with improved UI and functionality
const room = new WebsimSocket();

// Enhanced schema system
const schema = {
  models: {
    fields: {
      name: { type: 'string', required: true },
      description: { type: 'string', required: true },
      fields: { type: 'json', required: true },
      relationships: { type: 'json', required: false },
      timestamps: { type: 'boolean', required: false, default: true },
      softDelete: { type: 'boolean', required: false, default: false }
    }
  }
};

// Store for dynamic models and stats
let dynamicModels = {};
let modelStats = {};

// Toast notification system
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

// Modal system
function createModal(title, content) {
  const modal = document.createElement('div');
  modal.className = 'modal';
  modal.innerHTML = `
    <div class="modal-content">
      <div class="modal-header">
        <h2>${title}</h2>
        <button class="close-button" onclick="this.closest('.modal').remove()">×</button>
      </div>
      <div class="modal-body"></div>
    </div>
  `;
  modal.querySelector('.modal-body').appendChild(content);
  return modal;
}

// Schema management
async function initializeSchemaSystem() {
  const models = await room.collection('models')
    .filter({ deleted: { $ne: true } }) // Only get non-deleted models
    .getList();
  
  dynamicModels = {};
  modelStats = {};
  
  for (const model of models) {
    dynamicModels[model.name] = {
      fields: model.fields,
      relationships: model.relationships || {},
      timestamps: model.timestamps !== false,
      softDelete: model.softDelete || false
    };
    
    // Calculate stats
    const records = await room.collection(model.name)
      .filter({ deleted: { $ne: true } }) // Only get non-deleted records
      .getList();
    
    modelStats[model.name] = {
      recordCount: records.length,
      lastUpdated: records.length ? new Date(Math.max(...records.map(r => new Date(r.created_at)))) : null
    };
  }
  
  broadcastSchema();
}

// Broadcast schema to clients
function broadcastSchema() {
  room.send({
    type: 'schema',
    data: dynamicModels
  });
}

// Message handling
room.onmessage = (event) => {
  const { type } = event.data;
  if (type === 'getSchema') {
    room.send({
      type: 'schema',
      data: dynamicModels
    });
  }
};

// UI Components
function createFieldEditor(existingFields = {}) {
  const container = document.createElement('div');
  container.className = 'field-editor';
  
  const addFieldBtn = document.createElement('button');
  addFieldBtn.textContent = '+ Add Field';
  addFieldBtn.type = 'button'; // Set type to button to prevent form submission
  
  const fieldsList = document.createElement('div');
  fieldsList.className = 'fields-list';
  
  const fields = new Map(Object.entries(existingFields));
  
  addFieldBtn.onclick = (e) => {
    e.preventDefault(); // Prevent any potential form submission
    const fieldRow = document.createElement('div');
    fieldRow.className = 'field-row';
    
    const nameInput = document.createElement('input');
    nameInput.placeholder = 'Field name';
    
    const typeSelect = document.createElement('select');
    ['string', 'number', 'boolean', 'json', 'date'].forEach(type => {
      const option = document.createElement('option');
      option.value = type;
      option.textContent = type;
      typeSelect.appendChild(option);
    });
    
    const requiredCheck = document.createElement('input');
    requiredCheck.type = 'checkbox';
    const requiredLabel = document.createElement('label');
    requiredLabel.textContent = 'Required';
    requiredLabel.appendChild(requiredCheck);
    
    const removeBtn = document.createElement('button');
    removeBtn.textContent = '×';
    removeBtn.type = 'button'; // Set type to button to prevent form submission
    removeBtn.onclick = (e) => {
      e.preventDefault(); // Prevent any potential form submission
      fieldRow.remove();
      fields.delete(nameInput.value);
    };
    
    fieldRow.appendChild(nameInput);
    fieldRow.appendChild(typeSelect);
    fieldRow.appendChild(requiredLabel);
    fieldRow.appendChild(removeBtn);
    
    const updateField = () => {
      fields.set(nameInput.value, {
        type: typeSelect.value,
        required: requiredCheck.checked
      });
    };
    
    nameInput.onchange = updateField;
    typeSelect.onchange = updateField;
    requiredCheck.onchange = updateField;
    
    fieldsList.appendChild(fieldRow);
  };
  
  container.appendChild(addFieldBtn);
  container.appendChild(fieldsList);
  
  container.getFields = () => Object.fromEntries(fields);
  
  return container;
}

function createRelationshipEditor(existingRelationships = {}) {
  const container = document.createElement('div');
  container.className = 'relationship-editor';
  
  const addRelationBtn = document.createElement('button');
  addRelationBtn.textContent = '+ Add Relationship';
  addRelationBtn.type = 'button'; // Set type to button to prevent form submission
  
  const relationshipsList = document.createElement('div');
  relationshipsList.className = 'relationships-list';
  
  const relationships = new Map(Object.entries(existingRelationships));
  
  addRelationBtn.onclick = (e) => {
    e.preventDefault(); // Prevent any potential form submission
    const relationRow = document.createElement('div');
    relationRow.className = 'relation-row';
    
    const nameInput = document.createElement('input');
    nameInput.placeholder = 'Relationship name';
    
    const typeSelect = document.createElement('select');
    ['hasOne', 'hasMany', 'belongsTo'].forEach(type => {
      const option = document.createElement('option');
      option.value = type;
      option.textContent = type;
      typeSelect.appendChild(option);
    });
    
    const targetInput = document.createElement('input');
    targetInput.placeholder = 'Target model';
    
    const removeBtn = document.createElement('button');
    removeBtn.textContent = '×';
    removeBtn.type = 'button'; // Set type to button to prevent form submission
    removeBtn.onclick = (e) => {
      e.preventDefault(); // Prevent any potential form submission
      relationRow.remove();
      relationships.delete(nameInput.value);
    };
    
    relationRow.appendChild(nameInput);
    relationRow.appendChild(typeSelect);
    relationRow.appendChild(targetInput);
    relationRow.appendChild(removeBtn);
    
    const updateRelation = () => {
      relationships.set(nameInput.value, {
        type: typeSelect.value,
        target: targetInput.value
      });
    };
    
    nameInput.onchange = updateRelation;
    typeSelect.onchange = updateRelation;
    targetInput.onchange = updateRelation;
    
    relationshipsList.appendChild(relationRow);
  };
  
  container.appendChild(addRelationBtn);
  container.appendChild(relationshipsList);
  
  container.getRelationships = () => Object.fromEntries(relationships);
  
  return container;
}

function createModelEditor(existingModel = null) {
  const container = document.createElement('div');
  container.className = 'model-editor';
  
  const form = document.createElement('form');
  form.innerHTML = `
    <div class="form-group">
      <label>Model Name</label>
      <input name="name" required value="${existingModel?.name || ''}">
    </div>
    <div class="form-group">
      <label>Description</label>
      <textarea name="description" required>${existingModel?.description || ''}</textarea>
    </div>
    <div class="form-group">
      <label>Options</label>
      <div class="checkbox-group">
        <label>
          <input type="checkbox" name="timestamps" ${existingModel?.timestamps !== false ? 'checked' : ''}>
          Enable Timestamps
        </label>
        <label>
          <input type="checkbox" name="softDelete" ${existingModel?.softDelete ? 'checked' : ''}>
          Enable Soft Delete
        </label>
      </div>
    </div>
  `;
  
  const fieldEditor = createFieldEditor(existingModel?.fields);
  const relationshipEditor = createRelationshipEditor(existingModel?.relationships);
  
  form.appendChild(fieldEditor);
  form.appendChild(relationshipEditor);
  
  const submitBtn = document.createElement('button');
  submitBtn.textContent = existingModel ? 'Update Model' : 'Create Model';
  submitBtn.type = 'submit';
  form.appendChild(submitBtn);
  
  form.onsubmit = async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    
    const modelData = {
      name: formData.get('name'),
      description: formData.get('description'),
      fields: fieldEditor.getFields(),
      relationships: relationshipEditor.getRelationships(),
      timestamps: formData.get('timestamps') === 'on',
      softDelete: formData.get('softDelete') === 'on'
    };
    
    try {
      if (existingModel) {
        await room.collection('models').update(existingModel.id, modelData);
      } else {
        await room.collection('models').create(modelData);
      }
      await initializeSchemaSystem();
      showToast(`Model ${existingModel ? 'updated' : 'created'} successfully`, 'success');
      form.closest('.modal')?.remove();
    } catch (err) {
      showToast(`Error: ${err.message}`, 'error');
    }
  };
  
  container.appendChild(form);
  return container;
}

// Enhanced Admin UI
function createAdminPanel() {
  const container = document.createElement('div');
  container.className = 'admin-panel';
  
  // Sidebar
  const sidebar = document.createElement('div');
  sidebar.className = 'sidebar';
  sidebar.innerHTML = `
    <h2>Admin Panel</h2>
    <ul class="sidebar-menu">
      <li><a href="#dashboard" class="active">Dashboard</a></li>
      <li><a href="#models">Data Models</a></li>
      <li><a href="#records">Records</a></li>
      <li><a href="#settings">Settings</a></li>
    </ul>
  `;
  
  // Main content
  const content = document.createElement('div');
  content.className = 'main-content';
  
  // Initial view
  renderDashboard(content);
  
  // Navigation
  sidebar.querySelectorAll('a').forEach(link => {
    link.onclick = (e) => {
      e.preventDefault();
      sidebar.querySelectorAll('a').forEach(a => a.classList.remove('active'));
      link.classList.add('active');
      
      switch (link.getAttribute('href')) {
        case '#dashboard':
          renderDashboard(content);
          break;
        case '#models':
          renderModels(content);
          break;
        case '#records':
          renderRecords(content);
          break;
        case '#settings':
          renderSettings(content);
          break;
      }
    };
  });
  
  container.appendChild(sidebar);
  container.appendChild(content);
  return container;
}

function renderDashboard(container) {
  container.innerHTML = `
    <h1>Dashboard</h1>
    <div class="stats-grid">
      <div class="stat-card">
        <h3>Total Models</h3>
        <div class="value">${Object.keys(dynamicModels).length}</div>
      </div>
      <div class="stat-card">
        <h3>Total Records</h3>
        <div class="value">${Object.values(modelStats).reduce((sum, stat) => sum + stat.recordCount, 0)}</div>
      </div>
      <div class="stat-card">
        <h3>Active Users</h3>
        <div class="value">${Object.keys(room.party.peers).length}</div>
      </div>
    </div>
    
    <h2>Recent Activity</h2>
    <div class="recent-activity">
      ${Object.entries(modelStats)
        .filter(([, stats]) => stats.lastUpdated)
        .sort(([, a], [, b]) => b.lastUpdated - a.lastUpdated)
        .slice(0, 5)
        .map(([model, stats]) => `
          <div class="activity-item">
            <strong>${model}</strong> - Last updated ${stats.lastUpdated.toLocaleString()}
          </div>
        `).join('')}
    </div>
  `;
}

function renderModels(container) {
  container.innerHTML = `
    <div class="action-bar">
      <h1>Data Models</h1>
      <button id="newModelBtn">+ New Model</button>
    </div>
    <div class="model-list">
      ${Object.entries(dynamicModels)
        .filter(([name, model]) => !model.deleted) // Filter out deleted models
        .map(([name, model]) => `
          <div class="model-card" data-model="${name}">
            <h3>${name}</h3>
            <p>${model.description || ''}</p>
            <div class="model-stats">
              <small>${Object.keys(model.fields).length} fields</small> ·
              <small>${modelStats[name]?.recordCount || 0} records</small>
            </div>
            <div class="actions">
              <button class="edit-btn">Edit</button>
              <button class="delete-btn danger">Delete</button>
            </div>
          </div>
        `).join('')}
    </div>
  `;

  // Add event listeners using delegation
  const modelList = container.querySelector('.model-list');
  modelList.addEventListener('click', async (e) => {
    const modelCard = e.target.closest('.model-card');
    if (!modelCard) return;
    
    const modelName = modelCard.dataset.model;
    
    if (e.target.classList.contains('edit-btn')) {
      const models = await room.collection('models').filter({ 
        name: modelName,
        deleted: { $ne: true } // Only get non-deleted models
      }).getList();
      if (models.length) {
        document.body.appendChild(createModal('Edit Model', createModelEditor(models[0])));
      }
    } else if (e.target.classList.contains('delete-btn')) {
      if (confirm(`Are you sure you want to delete the model "${modelName}"?`)) {
        try {
          // Find the model document first
          const models = await room.collection('models').filter({ 
            name: modelName,
            deleted: { $ne: true } // Only get non-deleted models
          }).getList();
          if (models.length) {
            // Create a blank record to indicate deletion
            const blankModel = {
              name: modelName,
              description: '',
              fields: {},
              relationships: {},
              timestamps: false,
              softDelete: false,
              deleted: true,
              deleted_at: new Date().toISOString(),
              original_id: models[0].id
            };

            // Create the blank record
            await room.collection('models').create(blankModel);
            
            // Reinitialize schema system
            await initializeSchemaSystem();
            
            // Show success message
            showToast('Model marked as deleted successfully', 'success');
            
            // Re-render the models view
            renderModels(container);
          } else {
            showToast('Model not found', 'error');
          }
        } catch (err) {
          showToast(`Error: ${err.message}`, 'error');
        }
      }
    }
  });

  // Add event listener for new model button
  container.querySelector('#newModelBtn').addEventListener('click', () => {
    document.body.appendChild(createModal('Create Model', createModelEditor()));
  });
}

function renderRecords(container) {
  container.innerHTML = `
    <h1>Records</h1>
    <div class="tabs">
      ${Object.keys(dynamicModels).map(name => `
        <button class="tab" data-model="${name}">${name}</button>
      `).join('')}
    </div>
    <div id="records-container"></div>
  `;

  // Use event delegation for tabs
  container.querySelector('.tabs').addEventListener('click', (e) => {
    const tab = e.target.closest('button[data-model]');
    if (tab) {
      showModelRecords(tab.dataset.model);
    }
  });
}

function showModelRecords(modelName) {
  const container = document.getElementById('records-container');
  container.innerHTML = '';
  
  const model = dynamicModels[modelName];
  if (!model) return;
  
  const recordsContainer = document.createElement('div');
  recordsContainer.innerHTML = `
    <div class="action-bar">
      <input type="text" class="search-box" placeholder="Search records...">
      <button id="newRecordBtn">+ New Record</button>
    </div>
    <div class="records-list"></div>
  `;

  // Add event listener for new record button
  recordsContainer.querySelector('#newRecordBtn').addEventListener('click', () => {
    createRecord(modelName);
  });

  container.appendChild(recordsContainer);

  // Subscribe to record updates
  room.collection(modelName).subscribe(records => {
    const recordsList = recordsContainer.querySelector('.records-list');
    recordsList.innerHTML = records.map(record => `
      <div class="record">
        ${Object.entries(record)
          .filter(([key]) => key !== 'id')
          .map(([key, value]) => `
            <div><strong>${key}:</strong> ${JSON.stringify(value)}</div>
          `).join('')}
        <div class="record-actions">
          <button data-action="edit" data-id="${record.id}">Edit</button>
          <button data-action="delete" data-id="${record.id}" class="danger">Delete</button>
        </div>
      </div>
    `).join('');

    // Use event delegation for record actions
    recordsList.addEventListener('click', async (e) => {
      const button = e.target.closest('button[data-action]');
      if (!button) return;

      const action = button.dataset.action;
      const recordId = button.dataset.id;

      if (action === 'edit') {
        editRecord(modelName, recordId);
      } else if (action === 'delete') {
        deleteRecord(modelName, recordId);
      }
    });
  });
}

function renderSettings(container) {
  container.innerHTML = `
    <h1>Settings</h1>
    <div class="settings-grid">
      <div class="setting-card">
        <h3>Enable Timestamps</h3>
        <label>
          <input type="checkbox">
          Enable timestamps for all models
        </label>
      </div>
      <div class="setting-card">
        <h3>Enable Soft Delete</h3>
        <label>
          <input type="checkbox">
          Enable soft delete for all models
        </label>
      </div>
    </div>
  `;
}

async function createRecord(modelName) {
  const model = dynamicModels[modelName];
  if (!model) return;
  
  const container = document.createElement('div');
  container.className = 'record-editor';
  
  const form = document.createElement('form');
  form.innerHTML = `
    <h2>Create Record</h2>
  `;
  
  Object.entries(model.fields).forEach(([fieldName, config]) => {
    const input = document.createElement(config.type === 'json' ? 'textarea' : 'input');
    input.name = fieldName;
    input.placeholder = fieldName;
    input.required = config.required;
    if (config.type === 'number') input.type = 'number';
    if (config.type === 'date') input.type = 'date';
    form.appendChild(input);
  });
  
  const submitBtn = document.createElement('button');
  submitBtn.textContent = 'Create';
  form.appendChild(submitBtn);
  
  form.onsubmit = async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    
    const data = Object.fromEntries(formData.entries());
    
    try {
      await room.collection(modelName).create(data);
      form.reset();
      showToast(`Record created successfully`, 'success');
      container.remove();
    } catch (err) {
      showToast(`Error: ${err.message}`, 'error');
    }
  };
  
  container.appendChild(form);
  document.body.appendChild(container);
}

async function editRecord(modelName, recordId) {
  const model = dynamicModels[modelName];
  if (!model) return;
  
  const record = await room.collection(modelName).get(recordId);
  if (!record) return;
  
  const container = document.createElement('div');
  container.className = 'record-editor';
  
  const form = document.createElement('form');
  form.innerHTML = `
    <h2>Edit Record</h2>
  `;
  
  Object.entries(model.fields).forEach(([fieldName, config]) => {
    const input = document.createElement(config.type === 'json' ? 'textarea' : 'input');
    input.name = fieldName;
    input.value = record[fieldName];
    input.placeholder = fieldName;
    input.required = config.required;
    if (config.type === 'number') input.type = 'number';
    if (config.type === 'date') input.type = 'date';
    form.appendChild(input);
  });
  
  const submitBtn = document.createElement('button');
  submitBtn.textContent = 'Update';
  form.appendChild(submitBtn);
  
  form.onsubmit = async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    
    const data = Object.fromEntries(formData.entries());
    
    try {
      await room.collection(modelName).update(recordId, data);
      form.reset();
      showToast(`Record updated successfully`, 'success');
      container.remove();
    } catch (err) {
      showToast(`Error: ${err.message}`, 'error');
    }
  };
  
  container.appendChild(form);
  document.body.appendChild(container);
}

async function deleteRecord(modelName, recordId) {
  if (confirm(`Are you sure you want to delete this record?`)) {
    try {
      // First get the existing record
      const record = await room.collection(modelName).get(recordId);
      if (!record) {
        throw new Error('Record not found');
      }

      // Create a new blank record with the same name to indicate deletion
      const blankRecord = {
        name: record.name, // Preserve the name
        description: '', // Blank out description
        fields: {}, // Empty fields
        relationships: {}, // Empty relationships
        timestamps: false,
        softDelete: false,
        deleted: true, // Add a deleted flag
        deleted_at: new Date().toISOString(), // Add deletion timestamp
        original_id: recordId // Reference to original record
      };

      // Create the blank record
      await room.collection(modelName).create(blankRecord);

      showToast('Record marked as deleted successfully', 'success');
    } catch (err) {
      showToast(`Error: ${err.message}`, 'error');
    }
  }
}

// Initialize
initializeSchemaSystem().then(() => {
  const app = document.getElementById('app');
  app.innerHTML = '';
  app.appendChild(createAdminPanel());
});

// Subscribe to model changes
room.collection('models').subscribe(() => {
  initializeSchemaSystem();
});