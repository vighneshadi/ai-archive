// Simplified background script for AI Archive extension
console.log('AI Archive background script loaded');

// Configuration
const CONFIG = {
  APP_URL: 'http://localhost:5174'
};

// Handle messages from content script
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  console.log('Background received message:', request);

  if (request.action === 'saveConversation') {
    handleSaveConversation(request.data)
      .then(result => {
        console.log('Save result:', result);
        sendResponse(result);
      })
      .catch(error => {
        console.error('Save error:', error);
        sendResponse({ success: false, error: error.message });
      });
    return true;
  }

  if (request.action === 'checkAuth') {
    checkAuth()
      .then(result => sendResponse(result))
      .catch(error => sendResponse({ authenticated: false, error: error.message }));
    return true;
  }

  if (request.action === 'authenticate') {
    authenticate(request.data)
      .then(result => sendResponse(result))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true;
  }

  if (request.action === 'logout') {
    logout()
      .then(result => sendResponse(result))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true;
  }
});

// Save conversation to AI Archive app
async function handleSaveConversation(conversationData) {
  try {
    console.log('Saving conversation:', conversationData);

    // Get auth data
    const authData = await chrome.storage.local.get(['authToken', 'userId']);
    
    if (!authData.authToken || !authData.userId) {
      return { 
        success: false, 
        error: 'Please authenticate with AI Archive first',
        requiresAuth: true
      };
    }

    // Send to AI Archive app via postMessage
    // This is a simplified approach for development
    const message = {
      type: 'EXTENSION_DATA',
      data: {
        ...conversationData,
        userId: authData.userId,
        source: 'browser-extension'
      }
    };

    // Try to send to AI Archive app
    try {
      // This will work if the app is open in another tab
      const tabs = await chrome.tabs.query({ url: 'http://localhost:5174/*' });
      if (tabs.length > 0) {
        await chrome.tabs.sendMessage(tabs[0].id, message);
        return { success: true, message: 'Conversation saved to AI Archive!' };
      } else {
        // Fallback: open AI Archive in new tab
        await chrome.tabs.create({ url: CONFIG.APP_URL });
        return { 
          success: false, 
          error: 'AI Archive app not open. Please open it and try again.',
          requiresApp: true
        };
      }
    } catch (error) {
      console.error('Error sending to app:', error);
      return { 
        success: false, 
        error: 'Failed to communicate with AI Archive app' 
      };
    }

  } catch (error) {
    console.error('Error saving conversation:', error);
    return { success: false, error: error.message };
  }
}

// Check authentication
async function checkAuth() {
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
      await chrome.storage.local.remove(['authToken', 'userId', 'authenticatedAt']);
      return { authenticated: false, expired: true };
    }

    return { authenticated: true, userId };
  } catch (error) {
    console.error('Error checking authentication:', error);
    return { authenticated: false, error: error.message };
  }
}

// Handle authentication
async function authenticate(authData) {
  try {
    const { token, userId } = authData;
    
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

// Handle logout
async function logout() {
  try {
    await chrome.storage.local.remove(['authToken', 'userId', 'authenticatedAt']);
    console.log('User logged out');
    return { success: true };
  } catch (error) {
    console.error('Logout error:', error);
    return { success: false, error: error.message };
  }
}