// Server mode - Advanced schema and data management system
const room = new WebsimSocket();

// Enhanced schema system with relationships and validation
const schema = {
  models: {
    fields: {
      name: { type: 'string', required: true },
      description: { type: 'string', required: true },
      fields: { type: 'json', required: true },
      relationships: { type: 'json', required: false }
    }
  }
};

// Store dynamic models
let dynamicModels = {};

// Schema management functions
async function initializeSchemaSystem() {
  const models = await room.collection('models').getList();
  dynamicModels = {};
  
  models.forEach(model => {
    dynamicModels[model.name] = {
      fields: model.fields,
      relationships: model.relationships || {}
    };
  });
  
  broadcastSchema();
}

function broadcastSchema() {
  room.send({
    type: 'schema',
    data: dynamicModels
  });
}

// Handle schema requests and updates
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
function createFieldEditor() {
  const container = document.createElement('div');
  container.className = 'field-editor';
  
  const addFieldBtn = document.createElement('button');
  addFieldBtn.textContent = '+ Add Field';
  
  const fieldsList = document.createElement('div');
  fieldsList.className = 'fields-list';
  
  const fields = new Map();
  
  addFieldBtn.onclick = () => {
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
    removeBtn.onclick = () => {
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

function createRelationshipEditor() {
  const container = document.createElement('div');
  container.className = 'relationship-editor';
  
  const addRelationBtn = document.createElement('button');
  addRelationBtn.textContent = '+ Add Relationship';
  
  const relationshipsList = document.createElement('div');
  relationshipsList.className = 'relationships-list';
  
  const relationships = new Map();
  
  addRelationBtn.onclick = () => {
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
    removeBtn.onclick = () => {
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

function createModelBuilder() {
  const container = document.createElement('div');
  container.className = 'model-builder';
  
  const form = document.createElement('form');
  form.innerHTML = `
    <h3>Create New Model</h3>
    <input name="name" placeholder="Model name" required>
    <input name="description" placeholder="Model description" required>
  `;
  
  const fieldEditor = createFieldEditor();
  const relationshipEditor = createRelationshipEditor();
  
  form.appendChild(fieldEditor);
  form.appendChild(relationshipEditor);
  
  const submitBtn = document.createElement('button');
  submitBtn.textContent = 'Create Model';
  form.appendChild(submitBtn);
  
  form.onsubmit = async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    
    const modelData = {
      name: formData.get('name'),
      description: formData.get('description'),
      fields: fieldEditor.getFields(),
      relationships: relationshipEditor.getRelationships()
    };
    
    try {
      await room.collection('models').create(modelData);
      await initializeSchemaSystem();
      form.reset();
    } catch (err) {
      console.error('Error creating model:', err);
    }
  };
  
  container.appendChild(form);
  return container;
}

function renderDynamicModel(modelName, modelSchema) {
  const container = document.createElement('div');
  container.className = 'dynamic-model';
  
  const title = document.createElement('h2');
  title.textContent = modelName;
  container.appendChild(title);
  
  // Create form for the model
  const form = document.createElement('form');
  form.innerHTML = `<h3>Create ${modelName}</h3>`;
  
  Object.entries(modelSchema.fields).forEach(([fieldName, config]) => {
    const input = document.createElement(config.type === 'json' ? 'textarea' : 'input');
    input.name = fieldName;
    input.placeholder = fieldName;
    input.required = config.required;
    if (config.type === 'number') input.type = 'number';
    if (config.type === 'date') input.type = 'date';
    form.appendChild(input);
  });
  
  // Handle relationships
  if (modelSchema.relationships) {
    Object.entries(modelSchema.relationships).forEach(([relationName, config]) => {
      const relationLabel = document.createElement('label');
      relationLabel.textContent = `${relationName} (${config.type})`;
      form.appendChild(relationLabel);
      
      const relationSelect = document.createElement('select');
      relationSelect.name = `relation_${relationName}`;
      // Populate with related model options
      room.collection(config.target).subscribe(records => {
        relationSelect.innerHTML = records.map(record => 
          `<option value="${record.id}">${record.name || record.id}</option>`
        ).join('');
      });
      form.appendChild(relationSelect);
    });
  }
  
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
    } catch (err) {
      console.error(`Error creating ${modelName}:`, err);
    }
  };
  
  container.appendChild(form);
  
  // Records display
  const recordsContainer = document.createElement('div');
  recordsContainer.className = 'records';
  
  room.collection(modelName).subscribe(records => {
    recordsContainer.innerHTML = '';
    
    records.forEach(record => {
      const recordDiv = document.createElement('div');
      recordDiv.className = 'record';
      
      Object.entries(record).forEach(([key, value]) => {
        if (key !== 'id') {
          recordDiv.innerHTML += `<div><strong>${key}:</strong> ${value}</div>`;
        }
      });
      
      const deleteBtn = document.createElement('button');
      deleteBtn.textContent = 'Delete';
      deleteBtn.onclick = () => room.collection(modelName).delete(record.id);
      recordDiv.appendChild(deleteBtn);
      
      recordsContainer.appendChild(recordDiv);
    });
  });
  
  container.appendChild(recordsContainer);
  return container;
}

function renderApp() {
  const app = document.getElementById('app');
  app.innerHTML = `
    <h1>Advanced Data Management System</h1>
    <div id="model-builder"></div>
    <div id="dynamic-models"></div>
  `;
  
  app.querySelector('#model-builder').appendChild(createModelBuilder());
  
  // Render dynamic models
  const dynamicModelsContainer = app.querySelector('#dynamic-models');
  Object.entries(dynamicModels).forEach(([modelName, modelSchema]) => {
    dynamicModelsContainer.appendChild(renderDynamicModel(modelName, modelSchema));
  });
}

// Initialize
initializeSchemaSystem().then(() => {
  renderApp();
});

// Subscribe to model changes
room.collection('models').subscribe(() => {
  initializeSchemaSystem();
});