// Background service worker for AI Archive extension
console.log('AI Archive background script loaded');

// Configuration
const CONFIG = {
  APP_URL: 'http://localhost:5174',
  API_ENDPOINT: '/api/save-conversation'
};

// Ensure we're in a service worker context
if (typeof chrome !== 'undefined' && chrome.runtime) {
  console.log('Chrome extension APIs available');
} else {
  console.error('Chrome extension APIs not available');
}

// Handle messages from content script
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  console.log('Background received message:', request);

  if (request.action === 'saveConversation') {
    // Handle the save conversation request
    handleSaveConversation(request.data)
      .then(result => {
        console.log('Save conversation result:', result);
        sendResponse(result);
      })
      .catch(error => {
        console.error('Save conversation error:', error);
        sendResponse({ success: false, error: error.message });
      });
    
    // Return true to indicate we will send a response asynchronously
    return true;
  }
  
  // Handle other actions
  if (request.action === 'checkAuth') {
    checkAuthentication()
      .then(result => sendResponse(result))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true;
  }
  
  if (request.action === 'authenticate') {
    handleAuthentication(request.data)
      .then(result => sendResponse(result))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true;
  }
  
  if (request.action === 'logout') {
    handleLogout()
      .then(result => sendResponse(result))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true;
  }
});

// Save conversation to AI Archive app
async function handleSaveConversation(conversationData) {
  try {
    console.log('Saving conversation:', conversationData);

    // Get user authentication token from storage
    const result = await chrome.storage.local.get(['authToken', 'userId']);
    const { authToken, userId } = result;

    if (!authToken || !userId) {
      // Open popup for authentication
      await chrome.action.openPopup();
      return { 
        success: false, 
        error: 'Please authenticate with AI Archive first',
        requiresAuth: true
      };
    }

    // Prepare request data
    const requestData = {
      ...conversationData,
      userId: userId,
      source: 'browser-extension'
    };

    // Send to AI Archive app
    const response = await fetch(`${CONFIG.APP_URL}${CONFIG.API_ENDPOINT}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${authToken}`
      },
      body: JSON.stringify(requestData)
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.message || `HTTP ${response.status}: ${response.statusText}`);
    }

    const result = await response.json();
    console.log('Conversation saved successfully:', result);

    return { 
      success: true, 
      data: result,
      message: 'Conversation saved to AI Archive!'
    };

  } catch (error) {
    console.error('Error saving conversation:', error);
    return { 
      success: false, 
      error: error.message 
    };
  }
}

// Authentication handling is now in the main message listener above

// Handle user authentication
async function handleAuthentication(authData) {
  try {
    const { token, userId } = authData;
    
    // Store authentication data
    await chrome.storage.local.set({
      authToken: token,
      userId: userId,
      authenticatedAt: Date.now()
    });

    console.log('User authenticated successfully');
    return { success: true };

  } catch (error) {
    console.error('Authentication error:', error);
    return { success: false, error: error.message };
  }
}

// Authentication check is now in the main message listener above

// Check authentication status
async function checkAuthentication() {
  try {
    const result = await chrome.storage.local.get(['authToken', 'userId', 'authenticatedAt']);
    const { authToken, userId, authenticatedAt } = result;

    if (!authToken || !userId) {
      return { authenticated: false };
    }

    // Check if token is expired (24 hours)
    const tokenAge = Date.now() - (authenticatedAt || 0);
    const isExpired = tokenAge > 24 * 60 * 60 * 1000; // 24 hours

    if (isExpired) {
      // Clear expired token
      await chrome.storage.local.remove(['authToken', 'userId', 'authenticatedAt']);
      return { authenticated: false, expired: true };
    }

    return { authenticated: true, userId };

  } catch (error) {
    console.error('Error checking authentication:', error);
    return { authenticated: false, error: error.message };
  }
}

// Logout handling is now in the main message listener above

// Handle logout
async function handleLogout() {
  try {
    await chrome.storage.local.remove(['authToken', 'userId', 'authenticatedAt']);
    console.log('User logged out');
    return { success: true };
  } catch (error) {
    console.error('Logout error:', error);
    return { success: false, error: error.message };
  }
}
