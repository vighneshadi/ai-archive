// Simple test content script
console.log('🧪 TEST EXTENSION LOADED ON CHATGPT!');
console.log('Current URL:', window.location.href);
console.log('Document ready state:', document.readyState);

// Create a simple test button
const testButton = document.createElement('button');
testButton.innerHTML = '🧪 TEST BUTTON';
testButton.style.cssText = `
  position: fixed;
  top: 20px;
  right: 20px;
  z-index: 10000;
  background: red;
  color: white;
  border: none;
  padding: 10px;
  border-radius: 5px;
  cursor: pointer;
`;
testButton.addEventListener('click', () => {
  alert('Test extension works!');
  console.log('Test button clicked!');
});
document.body.appendChild(testButton);
console.log('✅ Test button injected');
