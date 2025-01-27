function startApp(mode) {
  // Hide launcher and show app container
  document.getElementById('launcher').style.display = 'none';
  document.getElementById('app').style.display = 'block';
  
  // Update URL with mode parameter
  const url = new URL(window.location);
  url.searchParams.set('mode', mode);
  window.history.pushState({}, '', url);

  // Load the appropriate script
  const script = document.createElement('script');
  script.type = 'module';
  script.src = mode === 'server' ? 'server.js' : 'client.js';
  document.body.appendChild(script);
}

// Handle browser back button
window.addEventListener('popstate', () => {
  const currentMode = new URLSearchParams(window.location.search).get('mode');
  if (!currentMode) {
    // If no mode in URL, show launcher
    document.getElementById('launcher').style.display = 'block';
    document.getElementById('app').style.display = 'none';
    document.getElementById('app').innerHTML = '';
    
    // Remove any previously loaded scripts
    const scripts = document.querySelectorAll('script[src*=".js"]');
    scripts.forEach(script => {
      if (script.src.includes('client.js') || script.src.includes('server.js')) {
        script.remove();
      }
    });
  }
});

// Check if we should start in a specific mode (from URL)
const urlMode = new URLSearchParams(window.location.search).get('mode');
if (urlMode === 'server' || urlMode === 'client') {
  startApp(urlMode);
}