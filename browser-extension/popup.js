// Popup script for AI Archive extension
console.log('AI Archive popup loaded');

// Configuration
const CONFIG = {
  APP_URL: 'http://localhost:5174'
};

// DOM elements
const authSection = document.getElementById('auth-section');
const statusSection = document.getElementById('status-section');
const loadingSection = document.getElementById('loading-section');
const messageContainer = document.getElementById('message-container');

const authButton = document.getElementById('auth-button');
const testConnectionBtn = document.getElementById('test-connection');
const devModeBtn = document.getElementById('dev-mode');
const openAppBtn = document.getElementById('open-app-btn');
const logoutBtn = document.getElementById('logout-btn');

// Initialize popup
document.addEventListener('DOMContentLoaded', initializePopup);

async function initializePopup() {
  try {
    showLoading();
    
    // Check authentication status
    const authStatus = await checkAuthentication();
    
    if (authStatus.authenticated) {
      showAuthenticatedState(authStatus);
    } else {
      showAuthenticationState();
    }
    
    hideLoading();
    
  } catch (error) {
    console.error('Error initializing popup:', error);
    showError('Failed to initialize extension');
    hideLoading();
  }
}

// Check authentication status
async function checkAuthentication() {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ action: 'checkAuth' }, (response) => {
      if (chrome.runtime.lastError) {
        resolve({ authenticated: false, error: chrome.runtime.lastError.message });
      } else {
        resolve(response);
      }
    });
  });
}

// Show authentication state
function showAuthenticationState() {
  authSection.classList.remove('hidden');
  statusSection.classList.add('hidden');
  
  // Set up auth button
  authButton.onclick = handleAuthenticationFlow;
  testConnectionBtn.onclick = testConnection;
  devModeBtn.onclick = enableDevMode;
}

// Show authenticated state
function showAuthenticatedState(authStatus) {
  authSection.classList.add('hidden');
  statusSection.classList.remove('hidden');
  
  // Set up action buttons
  openAppBtn.onclick = openAIArchive;
  logoutBtn.onclick = handleLogout;
}

// Test connection to AI Archive app
function testConnection() {
  showLoading();
  
  // Try multiple approaches to test the connection
  Promise.race([
    // Method 1: Direct fetch
    fetch(CONFIG.APP_URL, { mode: 'no-cors' }),
    // Method 2: Try to open a tab and check if it loads
    new Promise((resolve, reject) => {
      chrome.tabs.create({ url: CONFIG.APP_URL, active: false }, (tab) => {
        setTimeout(() => {
          chrome.tabs.get(tab.id, (tabInfo) => {
            if (tabInfo.status === 'complete') {
              resolve({ ok: true });
            } else {
              reject(new Error('Tab failed to load'));
            }
          });
        }, 2000);
      });
    })
  ])
  .then(response => {
    showSuccess('✅ AI Archive app is running and accessible!');
    hideLoading();
  })
  .catch(error => {
    console.error('Connection test failed:', error);
    showError('❌ AI Archive app is not accessible. Please check:\n\n1. Make sure "npm run dev" is running\n2. Open http://localhost:5174 in your browser\n3. Try refreshing the extension');
    hideLoading();
  });
}

// Enable development mode (skip authentication)
function enableDevMode() {
  showLoading();
  
  // Set fake authentication data for development
  chrome.storage.local.set({
    authToken: 'dev-token',
    userId: 'dev-user',
    authenticatedAt: Date.now()
  }, () => {
    showSuccess('✅ Development mode enabled! You can now save conversations without authentication.');
    hideLoading();
    
    // Show authenticated state
    setTimeout(() => {
      showAuthenticatedState({ authenticated: true, userId: 'dev-user' });
    }, 1000);
  });
}

// Handle authentication flow
function handleAuthenticationFlow() {
  // Just open the app directly - let the user handle authentication
  openAIArchive();
}

// Open AI Archive app
function openAIArchive() {
  // First check if the app is already open
  chrome.tabs.query({ url: 'http://localhost:5174/*' }, (tabs) => {
    if (tabs.length > 0) {
      // App is already open, focus on it
      chrome.tabs.update(tabs[0].id, { active: true });
      chrome.windows.update(tabs[0].windowId, { focused: true });
    } else {
      // App is not open, create new tab
      chrome.tabs.create({ url: CONFIG.APP_URL });
    }
  });
  window.close();
}

// Handle logout
async function handleLogout() {
  try {
    showLoading();
    
    const response = await new Promise((resolve) => {
      chrome.runtime.sendMessage({ action: 'logout' }, (response) => {
        if (chrome.runtime.lastError) {
          resolve({ success: false, error: chrome.runtime.lastError.message });
        } else {
          resolve(response);
        }
      });
    });
    
    if (response.success) {
      showAuthenticationState();
      showSuccess('Signed out successfully');
    } else {
      showError('Failed to sign out: ' + response.error);
    }
    
    hideLoading();
    
  } catch (error) {
    console.error('Logout error:', error);
    showError('Failed to sign out');
    hideLoading();
  }
}

// Show loading state
function showLoading() {
  loadingSection.classList.remove('hidden');
  authSection.classList.add('hidden');
  statusSection.classList.add('hidden');
}

// Hide loading state
function hideLoading() {
  loadingSection.classList.add('hidden');
}

// Show success message
function showSuccess(message) {
  showMessage(message, 'success');
}

// Show error message
function showError(message) {
  showMessage(message, 'error');
}

// Show message
function showMessage(message, type) {
  const messageDiv = document.createElement('div');
  messageDiv.className = type;
  messageDiv.textContent = message;
  
  messageContainer.innerHTML = '';
  messageContainer.appendChild(messageDiv);
  
  // Auto-hide after 3 seconds
  setTimeout(() => {
    messageDiv.remove();
  }, 3000);
}