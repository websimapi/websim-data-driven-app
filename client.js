// Client mode - Read-only access to collections
const room = new WebsimSocket();

// Schema definition will be fetched from server
let schema = {};

// Fetch schema from server mode
room.onmessage = (event) => {
  const { type, data } = event.data;
  if (type === 'schema') {
    schema = data;
    renderApp();
  }
};

// Request schema from server
room.send({ type: 'getSchema' });

function renderCollection(collectionName, schema) {
  const container = document.createElement('div');
  container.className = 'collection';
  
  const title = document.createElement('h2');
  title.textContent = collectionName;
  container.appendChild(title);

  const recordsContainer = document.createElement('div');
  recordsContainer.id = `${collectionName}-records`;
  container.appendChild(recordsContainer);

  // Subscribe to collection updates
  room.collection(collectionName).subscribe(records => {
    recordsContainer.innerHTML = '';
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
      
      recordsContainer.appendChild(recordDiv);
    });
  });

  return container;
}

function renderApp() {
  const app = document.getElementById('app');
  app.innerHTML = '<h1>Client Mode - Read Only</h1>';
  
  // Render each collection defined in schema
  Object.keys(schema).forEach(collectionName => {
    app.appendChild(renderCollection(collectionName, schema));
  });
}