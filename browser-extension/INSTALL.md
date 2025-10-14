# 🚀 Quick Installation Guide

## ✅ Fixed Issues
- Removed invalid icon references
- Cleaned up manifest.json
- Extension should now load properly

## 📦 Install Extension

### Step 1: Open Chrome Extensions
1. Go to `chrome://extensions/`
2. Enable **Developer mode** (toggle in top-right corner)

### Step 2: Load Extension
1. Click **"Load unpacked"**
2. Navigate to: `/Users/vighneshshankar/Projects/vibe-notes/browser-extension/`
3. Select the folder and click **"Select"**

### Step 3: Verify Installation
- You should see "AI Archive - ChatGPT Saver" in your extensions list
- No error messages should appear
- The extension should be enabled by default

### Step 4: Pin Extension (Optional)
1. Click the puzzle piece icon in Chrome toolbar
2. Find "AI Archive - ChatGPT Saver"
3. Click the pin icon to keep it visible

## 🧪 Test the Extension

### Test 1: Check Extension Status
1. Open `browser-extension/test-extension.html` in your browser
2. Click "Check Extension" button
3. Should show "✅ Extension is loaded and ready!"

### Test 2: Test with ChatGPT
1. Go to `https://chat.openai.com`
2. Start a conversation with ChatGPT
3. Look for the "💾 Save to AI Archive" button (top-right corner)
4. Click the button to test saving

### Test 3: Verify in AI Archive
1. Make sure AI Archive app is running (`npm run dev`)
2. Sign in to AI Archive
3. Save a conversation from ChatGPT
4. Check that it appears in your AI Archive

## 🔧 Troubleshooting

### If Extension Still Won't Load:
1. **Check file paths** - make sure all files are in the browser-extension folder
2. **Refresh extensions page** - sometimes Chrome needs a refresh
3. **Check console** - look for any error messages in Chrome DevTools

### If Save Button Doesn't Appear:
1. **Refresh ChatGPT page** - the content script needs to reload
2. **Check you're on chat.openai.com** - extension only works on ChatGPT
3. **Check extension is enabled** - make sure it's not disabled in extensions page

### If Save Fails:
1. **Check AI Archive is running** - should be on localhost:5174
2. **Check you're signed in** - extension needs authentication
3. **Check console logs** - look for error messages

## 📁 Extension Files
Make sure these files exist in the browser-extension folder:
- ✅ `manifest.json`
- ✅ `content-script.js`
- ✅ `background.js`
- ✅ `popup.html`
- ✅ `popup.js`

## 🎉 Success!
If everything works, you should be able to:
1. See the save button on ChatGPT
2. Click it to save conversations
3. See saved conversations in AI Archive
4. Edit titles and manage conversations

**The extension is now ready to use!** 🚀
