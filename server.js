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
      softDelete: { type: 'boolean', required: false, default: false },
      published: { type: 'boolean', required: false, default: false },
      allowClientRecords: { type: 'boolean', required: false, default: false }
    }
  }
};

// Store for dynamic models and stats
let dynamicModels = {};
let modelStats = {};

// Local storage key for draft models
const DRAFT_MODELS_KEY = 'draft_models';

// Load draft models from localStorage
function loadDraftModels() {
  const drafts = localStorage.getItem(DRAFT_MODELS_KEY);
  return drafts ? JSON.parse(drafts) : {};
}

// Save draft models to localStorage
function saveDraftModels(drafts) {
  localStorage.setItem(DRAFT_MODELS_KEY, JSON.stringify(drafts));
  // Broadcast draft changes to other admins
  room.send({
    type: 'draft_models_update',
    data: drafts
  });
}

// Initialize draft models
let draftModels = loadDraftModels();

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
  const publishedModels = await room.collection('models').filter({ published: true }).getList();
  dynamicModels = {};
  modelStats = {};
  
  // Combine published models and draft models
  for (const model of publishedModels) {
    dynamicModels[model.name] = {
      ...model,
      published: true
    };
  }

  // Add draft models
  Object.entries(draftModels).forEach(([name, model]) => {
    if (!dynamicModels[name]) {
      dynamicModels[name] = {
        ...model,
        published: false
      };
    }
  });
  
  // Calculate stats for all models
  for (const [name, model] of Object.entries(dynamicModels)) {
    if (model.published) {
      const records = await room.collection(name).getList();
      modelStats[name] = {
        recordCount: records.length,
        lastUpdated: records.length ? new Date(Math.max(...records.map(r => new Date(r.created_at)))) : null
      };
    } else {
      modelStats[name] = {
        recordCount: 0,
        lastUpdated: null
      };
    }
  }
  
  broadcastSchema();
}

// Message handling for real-time sync
room.onmessage = (event) => {
  const { type, data } = event.data;
  
  switch (type) {
    case 'getSchema':
      room.send({
        type: 'schema',
        data: dynamicModels
      });
      break;
    
    case 'draft_models_update':
     !function(){if(JSON.stringify(data)!==JSON.stringify(draftModels)){draftModels=data;localStorage.setItem(DRAFT_MODELS_KEY,JSON.stringify(draftModels));initializeSchemaSystem();}}();
      break;
  }
};

// Add the missing broadcastSchema function
function broadcastSchema() {
  // Broadcast current schema to all connected clients
  room.send({
    type: 'schema',
    data: dynamicModels
  });
}

// Modified model creation/update functions
async function saveModel(modelData, existingModel = null) {
  try {
    if (modelData.published) {
      // Save to database if published
      if (existingModel?.id) {
        await room.collection('models').update(existingModel.id, modelData);
      } else {
        // When publishing a draft, also transfer any draft data to the collection
        const storageKey = `model_data_${modelData.name}`;
        const draftData = JSON.parse(localStorage.getItem(storageKey) || '[]');
        
        // First create the model
        const createdModel = await room.collection('models').create(modelData);
        
        // Then create all the draft records in the actual collection
        for (const record of draftData) {
          const { id, created_at, ...data } = record; // Remove draft-specific fields
          await room.collection(modelData.name).create(data);
        }
        
        // Clear the draft data and remove from draftModels
        localStorage.removeItem(storageKey);
        delete draftModels[modelData.name];
        saveDraftModels(draftModels);
      }
    } else {
      // If it's an update to an existing draft
      if (existingModel) {
        const oldName = existingModel.name;
        // If name changed, we need to handle draft data transfer
        if (oldName !== modelData.name) {
          const oldStorageKey = `model_data_${oldName}`;
          const newStorageKey = `model_data_${modelData.name}`;
          // Transfer any existing draft data to new key
          const draftData = JSON.parse(localStorage.getItem(oldStorageKey) || '[]');
          if (draftData.length > 0) {
            localStorage.setItem(newStorageKey, JSON.stringify(draftData));
            localStorage.removeItem(oldStorageKey);
          }
          // Remove old draft model
          delete draftModels[oldName];
        }
      }
      
      // Save/update draft model
      draftModels[modelData.name] = modelData;
      saveDraftModels(draftModels);
    }
    
    await initializeSchemaSystem();
    showToast(`Model ${existingModel ? 'updated' : 'created'} successfully`, 'success');
    return true;
  } catch (err) {
    showToast(`Error: ${err.message}`, 'error');
    return false;
  }
}

// Modified model deletion
async function deleteModel(modelName) {
  try {
    const model = dynamicModels[modelName];
    
    if (model.published) {
      // Delete from database if published
      const models = await room.collection('models').filter({ name: modelName }).getList();
      if (models.length) {
        await room.collection('models').delete(models[0].id);
      }
    } else {
      // Delete from draft models
      delete draftModels[modelName];
      saveDraftModels(draftModels);
    }
    
    await initializeSchemaSystem();
    showToast('Model deleted successfully', 'success');
    return true;
  } catch (err) {
    showToast(`Error: ${err.message}`, 'error');
    return false;
  }
}

// Modified model editor to include publish toggle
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
        <label>
          <input type="checkbox" name="published" ${existingModel?.published ? 'checked' : ''}>
          Publish Model
        </label>
        <label>
          <input type="checkbox" name="allowClientRecords" ${existingModel?.allowClientRecords ? 'checked' : ''}>
          Allow Client Record Creation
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
      softDelete: formData.get('softDelete') === 'on',
      published: formData.get('published') === 'on',
      allowClientRecords: formData.get('allowClientRecords') === 'on'
    };
    
    if (await saveModel(modelData, existingModel)) {
      form.closest('.modal')?.remove();
    }
  };
  
  container.appendChild(form);
  return container;
}

function createFieldEditor(existingFields = {}) {
  const container = document.createElement('div');
  container.className = 'field-editor';
  
  const addFieldBtn = document.createElement('button');
  addFieldBtn.textContent = '+ Add Field';
  addFieldBtn.type = 'button';
  
  const fieldsList = document.createElement('div');
  fieldsList.className = 'fields-list';
  
  const fields = new Map(Object.entries(existingFields));
  
  // Function to add a new field row
  const addFieldRow = (name = '', config = { type: 'string', required: false }) => {
    const fieldRow = document.createElement('div');
    fieldRow.className = 'field-row';
    
    const nameInput = document.createElement('input');
    nameInput.placeholder = 'Field name';
    nameInput.value = name;
    
    const typeSelect = document.createElement('select');
    ['string', 'number', 'boolean', 'json', 'date'].forEach(type => {
      const option = document.createElement('option');
      option.value = type;
      option.textContent = type;
      option.selected = type === config.type;
      typeSelect.appendChild(option);
    });
    
    const requiredCheck = document.createElement('input');
    requiredCheck.type = 'checkbox';
    requiredCheck.checked = config.required;
    const requiredLabel = document.createElement('label');
    requiredLabel.textContent = 'Required';
    requiredLabel.appendChild(requiredCheck);
    
    const removeBtn = document.createElement('button');
    removeBtn.textContent = '×';
    removeBtn.type = 'button';
    removeBtn.onclick = (e) => {
      e.preventDefault();
      fieldRow.remove();
      fields.delete(nameInput.value);
    };
    
    fieldRow.appendChild(nameInput);
    fieldRow.appendChild(typeSelect);
    fieldRow.appendChild(requiredLabel);
    fieldRow.appendChild(removeBtn);
    
    const updateField = () => {
      const oldName = nameInput.dataset.oldName;
      if (oldName && oldName !== nameInput.value) {
        fields.delete(oldName);
      }
      fields.set(nameInput.value, {
        type: typeSelect.value,
        required: requiredCheck.checked
      });
      nameInput.dataset.oldName = nameInput.value;
    };
    
    nameInput.dataset.oldName = name;
    nameInput.onchange = updateField;
    typeSelect.onchange = updateField;
    requiredCheck.onchange = updateField;
    
    fieldsList.appendChild(fieldRow);
    updateField();
  };
  
  addFieldBtn.onclick = () => addFieldRow();
  
  container.appendChild(addFieldBtn);
  container.appendChild(fieldsList);
  
  // Add existing fields
  Object.entries(existingFields).forEach(([name, config]) => {
    addFieldRow(name, config);
  });
  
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

// Modified model list rendering with edit button for drafts
function renderModels(container) {
  container.innerHTML = `
    <div class="action-bar">
      <h1>Data Models</h1>
      <div class="action-buttons">
        <button id="previewClientBtn">Preview Client View</button>
        <button id="newModelBtn">+ New Model</button>
      </div>
    </div>
    <div class="model-list">
      ${Object.entries(dynamicModels).map(([name, model]) => `
        <div class="model-card ${model.published ? 'published' : 'draft'}" data-model="${name}">
          <div class="model-status">${model.published ? 'Published' : 'Draft'}</div>
          <h3>${name}</h3>
          <p>${model.description || ''}</p>
          <div class="model-stats">
            <small>${Object.keys(model.fields).length} fields</small> ·
            <small>${modelStats[name]?.recordCount || 0} records</small>
          </div>
          ${!model.published ? `
            <div class="actions">
              <button class="edit-draft-btn">Edit Draft</button>
              <button class="manage-data-btn">Manage Data</button>
              <button class="publish-btn">Publish</button>
            </div>
          ` : ''}
        </div>
      `).join('')}
    </div>
  `;

  // Add event listener for preview button
  container.querySelector('#previewClientBtn').addEventListener('click', () => {
    showClientPreview();
  });

  // Add event listeners using delegation
  const modelList = container.querySelector('.model-list');
  modelList.addEventListener('click', async (e) => {
    const modelCard = e.target.closest('.model-card');
    if (!modelCard) return;
    
    const modelName = modelCard.dataset.model;
    const model = dynamicModels[modelName];

    if (e.target.classList.contains('edit-draft-btn') && !model.published) {
      document.body.appendChild(createModal('Edit Draft Model', createModelEditor(model)));
    } else if (e.target.classList.contains('manage-data-btn') && !model.published) {
      document.body.appendChild(createModal('Manage Model Data', createDataManager(modelName)));
    } else if (e.target.classList.contains('publish-btn') && !model.published) {
      if (confirm(`Are you sure you want to publish the "${modelName}" model? This will make it available to all clients and transfer any draft data to the live database.`)) {
        const publishedModel = {
          ...model,
          published: true
        };
        await saveModel(publishedModel);
        showToast(`Model "${modelName}" published successfully!`, 'success');
      }
    }
  });

  // Add event listener for new model button
  container.querySelector('#newModelBtn').addEventListener('click', () => {
    document.body.appendChild(createModal('Create Model', createModelEditor()));
  });
}

// Add new function to manage unpublished model data
function createDataManager(modelName) {
  const container = document.createElement('div');
  container.className = 'data-manager';

  const model = dynamicModels[modelName];
  if (!model || model.published) return container;

  // Get data from localStorage
  const storageKey = `model_data_${model.name}`;
  let modelData = JSON.parse(localStorage.getItem(storageKey) || '[]');

  function saveModelData() {
    localStorage.setItem(storageKey, JSON.stringify(modelData));
    // Broadcast changes to other admins
    room.send({
      type: 'model_data_update',
      modelName,
      data: modelData
    });
  }

  // Create form for new entries
  const form = document.createElement('form');
  form.className = 'data-entry-form';
  form.innerHTML = `
    <h3>Add New Entry</h3>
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
    <button type="submit">Add Entry</button>
  `;

  form.onsubmit = (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    
    const data = Object.fromEntries(formData.entries());
    
    // Add timestamp
    data.created_at = new Date().toISOString();
    data.id = Date.now().toString();
    
    modelData.push(data);
    saveModelData();
    renderDataTable();
    form.reset();
    showToast('Entry added successfully', 'success');
  };

  // Create table for existing entries
  const dataTable = document.createElement('div');
  dataTable.className = 'data-table';

  function renderDataTable() {
    dataTable.innerHTML = `
      <h3>Existing Entries</h3>
      ${modelData.length === 0 ? '<p>No entries yet</p>' : `
        <table>
          <thead>
            <tr>
              〖${Object.keys(model.fields).map(field => `
                <th>${field}</th>
              `).join('')}〗
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${modelData.map(entry => `
              <tr>
                ${Object.keys(model.fields).map(field => `
                  <td>${entry[field] || ''}</td>
                `).join('')}
                <td>
                  <button type="button" class="delete-entry" data-id="${entry.id}">Delete</button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `}
    `;

    // Add event listeners for delete buttons
    dataTable.querySelectorAll('.delete-entry').forEach(button => {
      button.onclick = () => {
        const id = button.dataset.id;
        modelData = modelData.filter(entry => entry.id !== id);
        saveModelData();
        renderDataTable();
        showToast('Entry deleted successfully', 'success');
      };
    });
  }

  // Initial render
  renderDataTable();

  // Subscribe to data updates from other admins
  room.onmessage = (event) => {
    if (event.data.type === 'model_data_update' && event.data.modelName === modelName) {
      modelData = event.data.data;
      renderDataTable();
    }
  };

  container.appendChild(form);
  container.appendChild(dataTable);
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
          <button class="edit-btn" data-action="edit" data-id="${record.id}">Edit</button>
          <button class="delete-btn danger" data-action="delete" data-id="${record.id}">Delete</button>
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
      await room.collection(modelName).delete(recordId);
      showToast('Record deleted successfully', 'success');
    } catch (err) {
      showToast(`Error: ${err.message}`, 'error');
    }
  }
}

// Update the showClientPreview function to accurately mirror the client view
function showClientPreview() {
  // Create container for the preview
  const previewContainer = document.createElement('div');
  previewContainer.className = 'client-preview';
  
  // Add client mode header to match client view
  previewContainer.innerHTML = '<h1>Client Mode - Read Only</h1>';

  // Only subscribe to published models from the database
  room.collection('models').filter({ published: true }).subscribe(models => {
    // Clear existing content
    const collectionsContainer = previewContainer.querySelector('.collections-container') || 
      (() => {
        const container = document.createElement('div');
        container.className = 'collections-container';
        previewContainer.appendChild(container);
        return container;
      })();
    
    collectionsContainer.innerHTML = '';

    // No published models message
    if (!models.length) {
      collectionsContainer.innerHTML = '<p>No published models available for preview.</p>';
      return;
    }

    // Render each published collection
    models.forEach(model => {
      const container = document.createElement('div');
      container.className = 'collection';
      
      const title = document.createElement('h2');
      title.textContent = model.name;
      container.appendChild(title);

      const recordsContainer = document.createElement('div');
      recordsContainer.id = `${model.name}-records`;
      recordsContainer.className = 'records-container';

      // Subscribe to collection records
      room.collection(model.name).subscribe(records => {
        recordsContainer.innerHTML = '';
        
        if (records.length === 0) {
          recordsContainer.innerHTML = '<p>No records found</p>';
          return;
        }

        records.forEach(record => {
          const recordDiv = document.createElement('div');
          recordDiv.className = 'record';
          
          // Display fields based on schema
          Object.keys(model.fields).forEach(field => {
            const value = record[field];
            if (value !== undefined) {
              recordDiv.innerHTML += `<div><strong>${field}:</strong> ${JSON.stringify(value)}</div>`;
            }
          });
          
          recordsContainer.appendChild(recordDiv);
        });
      });

      container.appendChild(recordsContainer);
      collectionsContainer.appendChild(container);
    });
  });

  // Create and show the modal
  const modal = createModal('Client Preview', previewContainer);
  document.body.appendChild(modal);
}

// Add these additional CSS styles for the preview
document.head.appendChild(document.createElement('style')).textContent = `
  .client-preview {
    padding: 20px;
    background: #f8f9fa;
    border-radius: 8px;
    max-height: 70vh;
    overflow-y: auto;
    min-width: 600px;
  }

  .client-preview h1 {
    margin-top: 0;
    color: #2c3e50;
    font-size: 1.8em;
    margin-bottom: 30px;
  }

  .client-preview .collection {
    background: white;
    padding: 20px;
    margin-bottom: 20px;
    border-radius: 6px;
    box-shadow: 0 1px 3px rgba(0,0,0,0.1);
  }

  .client-preview .collection h2 {
    margin-top: 0;
    color: #2c3e50;
    font-size: 1.5em;
    margin-bottom: 20px;
  }

  .client-preview .records-container {
    display: grid;
    gap: 10px;
  }

  .client-preview .record {
    background: #f8f9fa;
    padding: 15px;
    border-radius: 6px;
    margin: 0;
  }

  .client-preview .record strong {
    color: #2c3e50;
  }

  .modal-content {
    max-width: 800px;
  }
`;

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