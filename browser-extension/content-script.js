// Content script for ChatGPT page
console.log('AI Archive extension loaded on ChatGPT');
console.log('Current URL:', window.location.href);
console.log('Document ready state:', document.readyState);

// Configuration
const CONFIG = {
  APP_URL: 'http://localhost:5174', // Your app URL
  SAVE_BUTTON_ID: 'ai-archive-save-btn',
  CONVERSATION_SELECTOR: '[data-message-author-role]',
  USER_MESSAGE_SELECTOR: '[data-message-author-role="user"]',
  ASSISTANT_MESSAGE_SELECTOR: '[data-message-author-role="assistant"]'
};

// Inject save button into ChatGPT interface
function injectSaveButton() {
  console.log('Attempting to inject save button...');
  
  // Check if button already exists
  if (document.getElementById(CONFIG.SAVE_BUTTON_ID)) {
    console.log('Save button already exists');
    return;
  }

  // Find the main chat container
  const chatContainer = document.querySelector('main') || document.querySelector('[role="main"]');
  console.log('Chat container found:', chatContainer);
  
  if (!chatContainer) {
    console.log('ChatGPT container not found, retrying...');
    setTimeout(injectSaveButton, 1000);
    return;
  }

  // Create save button
  const saveButton = document.createElement('button');
  saveButton.id = CONFIG.SAVE_BUTTON_ID;
  saveButton.innerHTML = '💾 Save to AI Archive';
  saveButton.className = 'ai-archive-save-button';
  
  // Style the button
  saveButton.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    z-index: 10000;
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    color: white;
    border: none;
    padding: 12px 20px;
    border-radius: 25px;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
    box-shadow: 0 4px 15px rgba(102, 126, 234, 0.4);
    transition: all 0.3s ease;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  `;

  // Add hover effects
  saveButton.addEventListener('mouseenter', () => {
    saveButton.style.transform = 'translateY(-2px)';
    saveButton.style.boxShadow = '0 6px 20px rgba(102, 126, 234, 0.6)';
  });

  saveButton.addEventListener('mouseleave', () => {
    saveButton.style.transform = 'translateY(0)';
    saveButton.style.boxShadow = '0 4px 15px rgba(102, 126, 234, 0.4)';
  });

  // Add click handler
  saveButton.addEventListener('click', handleSaveConversation);

  // Insert button
  document.body.appendChild(saveButton);
  console.log('AI Archive save button injected successfully');
  console.log('Button element:', saveButton);
  console.log('Button position:', saveButton.getBoundingClientRect());
}

// Extract conversation data from ChatGPT page
function extractConversation() {
  const messages = [];
  
  // Find all message elements
  const messageElements = document.querySelectorAll(CONFIG.CONVERSATION_SELECTOR);
  
  messageElements.forEach((element, index) => {
    const role = element.getAttribute('data-message-author-role');
    const content = element.textContent?.trim();
    
    if (content && (role === 'user' || role === 'assistant')) {
      messages.push({
        role: role === 'user' ? 'user' : 'assistant',
        content: content
      });
    }
  });

  return messages;
}

// Handle save button click
async function handleSaveConversation() {
  const saveButton = document.getElementById(CONFIG.SAVE_BUTTON_ID);
  
  try {
    // Show loading state
    saveButton.innerHTML = '⏳ Saving...';
    saveButton.disabled = true;
    
    // Extract conversation
    const messages = extractConversation();
    
    if (messages.length === 0) {
      throw new Error('No conversation found. Please make sure you have a conversation with ChatGPT.');
    }

    // Generate title from first user message
    const firstUserMessage = messages.find(msg => msg.role === 'user');
    const title = firstUserMessage ? 
      firstUserMessage.content.substring(0, 50) + (firstUserMessage.content.length > 50 ? '...' : '') :
      'ChatGPT Conversation';

    // Prepare conversation data
    const conversationData = {
      title: title,
      content: formatConversationContent(messages),
      tags: ['chatgpt', 'imported'],
      timestamp: new Date().toISOString()
    };

    // Send to background script
    const response = await chrome.runtime.sendMessage({
      action: 'saveConversation',
      data: conversationData
    });

    if (response.success) {
      saveButton.innerHTML = '✅ Saved!';
      saveButton.style.background = 'linear-gradient(135deg, #4CAF50, #45a049)';
      
      // Reset after 2 seconds
      setTimeout(() => {
        saveButton.innerHTML = '💾 Save to AI Archive';
        saveButton.style.background = 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)';
        saveButton.disabled = false;
      }, 2000);
    } else {
      throw new Error(response.error || 'Failed to save conversation');
    }

  } catch (error) {
    console.error('Error saving conversation:', error);
    saveButton.innerHTML = '❌ Error';
    saveButton.style.background = 'linear-gradient(135deg, #f44336, #d32f2f)';
    
    // Reset after 3 seconds
    setTimeout(() => {
      saveButton.innerHTML = '💾 Save to AI Archive';
      saveButton.style.background = 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)';
      saveButton.disabled = false;
    }, 3000);
  }
}

// Format conversation content for the app
function formatConversationContent(messages) {
  return messages.map(msg => {
    const role = msg.role === 'user' ? '👤 You' : '🤖 ChatGPT';
    return `${role}: ${msg.content}`;
  }).join('\n\n');
}

// Initialize when page loads
function initialize() {
  console.log('Initializing AI Archive extension...');
  
  // Multiple initialization strategies
  const initStrategies = [
    // Strategy 1: Wait for DOM ready
    () => {
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
          console.log('DOM loaded, attempting injection...');
          attemptInjection();
        });
      } else {
        console.log('DOM already ready, attempting injection...');
        attemptInjection();
      }
    },
    
    // Strategy 2: Wait for ChatGPT elements
    () => {
      const checkForChat = () => {
        const chatContainer = document.querySelector('main') || 
                             document.querySelector('[role="main"]') ||
                             document.querySelector('[data-testid="conversation-turn-3"]') ||
                             document.querySelector('.conversation');
        
        console.log('Looking for chat container...', chatContainer);
        
        if (chatContainer) {
          console.log('Chat container found, injecting button...');
          injectSaveButton();
        } else {
          console.log('Chat container not found, retrying in 500ms...');
          setTimeout(checkForChat, 500);
        }
      };
      
      // Start checking immediately and also after a delay
      checkForChat();
      setTimeout(checkForChat, 2000);
    },
    
    // Strategy 3: Wait for any ChatGPT-specific elements
    () => {
      const checkForChatGPT = () => {
        const chatElements = document.querySelectorAll('[data-message-author-role], .conversation, main, [role="main"]');
        console.log('Found chat elements:', chatElements.length);
        
        if (chatElements.length > 0) {
          console.log('ChatGPT elements found, injecting button...');
          injectSaveButton();
        } else {
          console.log('No ChatGPT elements found, retrying...');
          setTimeout(checkForChatGPT, 1000);
        }
      };
      
      setTimeout(checkForChatGPT, 1000);
    }
  ];
  
  // Try all strategies
  initStrategies.forEach((strategy, index) => {
    console.log(`Trying initialization strategy ${index + 1}...`);
    strategy();
  });
  
  // Also listen for navigation changes (ChatGPT is a SPA)
  let lastUrl = location.href;
  const observer = new MutationObserver(() => {
    const url = location.href;
    if (url !== lastUrl) {
      console.log('URL changed, re-initializing...');
      lastUrl = url;
      setTimeout(attemptInjection, 1000);
    }
  });
  
  observer.observe(document, { subtree: true, childList: true });
}

// Attempt to inject the button
function attemptInjection() {
  console.log('Attempting to inject save button...');
  
  // Check if button already exists
  if (document.getElementById(CONFIG.SAVE_BUTTON_ID)) {
    console.log('Save button already exists, skipping injection');
    return;
  }
  
  // Try to inject
  injectSaveButton();
}

// Start the extension
console.log('Starting AI Archive extension...');
initialize();