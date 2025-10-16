import { useState, useEffect } from 'react'
import { auth, googleProvider, db } from './firebase'
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth'
import { collection, doc, onSnapshot, query, where, setDoc, deleteDoc } from 'firebase/firestore'
import './App.css'

interface Comment {
  id: string
  text: string
  timestamp: Date
  author: string
}

interface Note {
  id: string
  title: string
  content: string
  tags: string[]
  date: string
  type?: 'conversation' | 'note'
  createdAt?: Date
  comments?: Comment[]
}

function App() {
  const [notes, setNotes] = useState<Note[]>([])
  const [user, setUser] = useState<User | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [newTitle, setNewTitle] = useState('')
  const [newContent, setNewContent] = useState('')
  const [newTags, setNewTags] = useState('')
  const [showAddForm, setShowAddForm] = useState(false)
  const [selectedNote, setSelectedNote] = useState<Note | null>(null)
  const [showModal, setShowModal] = useState(false)
  const [activeTagFilter, setActiveTagFilter] = useState<string>('')
  const [showTagSuggestions, setShowTagSuggestions] = useState(false)
  const [showImportForm, setShowImportForm] = useState(false)
  const [importText, setImportText] = useState('')
  const [parsedConversation, setParsedConversation] = useState<{role: string, content: string}[]>([])
  const [editingTitle, setEditingTitle] = useState(false)
  const [editTitle, setEditTitle] = useState('')
  
  // Advanced filtering states
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false)
  const [dateRange, setDateRange] = useState<{start: string, end: string}>({start: '', end: ''})
  const [contentTypeFilter, setContentTypeFilter] = useState<'all' | 'conversation' | 'note'>('all')
  const [selectedTags, setSelectedTags] = useState<string[]>([])
  const [sortBy, setSortBy] = useState<'date' | 'title' | 'relevance'>('date')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')
  
  // Auto-tagging states
  const [suggestedTags, setSuggestedTags] = useState<string[]>([])
  const [isGeneratingTags, setIsGeneratingTags] = useState(false)
  const [showAITagSuggestions, setShowAITagSuggestions] = useState(false)
  
  // Comments and annotations states
  const [newComment, setNewComment] = useState('')
  const [editingComment, setEditingComment] = useState<string | null>(null)
  const [editCommentText, setEditCommentText] = useState('')
  
  // Tag editing states
  const [editingTags, setEditingTags] = useState(false)
  const [newTag, setNewTag] = useState('')
  const [tagSuggestions, setTagSuggestions] = useState<string[]>([])
  const [showTagSuggestionsDropdown, setShowTagSuggestionsDropdown] = useState(false)
  

  // Auth state listener and data source wiring
  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser)

      if (currentUser) {
        // If first time logging in on this device, migrate local notes
        const migratedFlagKey = `migrated-${currentUser.uid}`
        const shouldMigrate = !localStorage.getItem(migratedFlagKey)
        const local = localStorage.getItem('my-chats-notes')

        if (shouldMigrate && local) {
          try {
            const localNotes: Note[] = JSON.parse(local)
            const notesRef = collection(db, 'notes')
            // Write each note under user's UID using the same id as doc id
            for (const n of localNotes) {
              const noteDoc = doc(notesRef, n.id)
              await setDoc(noteDoc, {
                ...n,
                userId: currentUser.uid,
              }, { merge: true })
            }
            localStorage.setItem(migratedFlagKey, 'true')
            // Clear local to avoid duplicate displays
            localStorage.removeItem('my-chats-notes')
          } catch (e) {
            // If migration fails, do nothing; user still sees cloud notes via listener below
          }
        }

        // Subscribe to user's notes in Firestore
        const notesRef = collection(db, 'notes')
        const q = query(notesRef, where('userId', '==', currentUser.uid))
        const unsubscribeNotes = onSnapshot(q, (snap) => {
          const data: Note[] = snap.docs.map((d) => {
            const v = d.data() as any
            return {
              id: v.id || d.id,
              title: v.title || '',
              content: v.content || '',
              tags: Array.isArray(v.tags) ? v.tags : [],
              date: v.date || new Date().toLocaleDateString(),
            }
          })
          setNotes(data)
        })

        return () => {
          unsubscribeNotes()
        }
      } else {
        // No user: fall back to localStorage
    const savedNotes = localStorage.getItem('my-chats-notes')
    if (savedNotes) {
      setNotes(JSON.parse(savedNotes))
        } else {
          setNotes([])
        }
      }
    })

    return () => {
      unsubscribeAuth()
    }
  }, [])

  // Persist locally only when signed out
  useEffect(() => {
    if (!user) {
    localStorage.setItem('my-chats-notes', JSON.stringify(notes))
    }
  }, [notes, user])

  // Get all unique tags from notes
  const getAllTags = (): string[] => {
    const allTags = notes.flatMap(note => note.tags)
    return [...new Set(allTags)].sort()
  }

  // Generate smart title using AI
  const generateTitle = async (content: string): Promise<string> => {
    if (!content.trim()) return 'Conversation'
    
    console.log('🤖 Starting AI title generation...')
    console.log('API Key available:', !!import.meta.env.VITE_OPENAI_API_KEY)
    console.log('API Key starts with:', import.meta.env.VITE_OPENAI_API_KEY?.substring(0, 10) + '...')
    
    try {
      // Extract the first user message for context
      const userMessages = content.split('\n')
        .filter(line => line.includes('👤 You:') || line.includes('You:'))
        .map(line => line.replace(/👤 You:\s*/, '').replace(/You:\s*/, '').trim())
        .filter(msg => msg.length > 0)
      
      const firstMessage = userMessages[0] || content.substring(0, 200)
      console.log('First message for AI:', firstMessage)
      
      // Call AI API to generate a smart title
      console.log('🚀 Making API call to OpenAI...')
      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${import.meta.env.VITE_OPENAI_API_KEY}`
        },
        body: JSON.stringify({
          model: 'gpt-3.5-turbo',
          messages: [
            {
              role: 'system',
              content: 'Read the following ChatGPT conversation and generate a short, descriptive title that clearly summarizes the main topic or purpose of the chat. The title should be under 60 characters or 4–5 words, concise yet specific.\n\nOutput:\nA single title only — no explanations, punctuation, or quotes.'
            },
            {
              role: 'user',
              content: `User's message: "${firstMessage}"`
            }
          ],
          max_tokens: 20,
          temperature: 0.3
        })
      })
      
      console.log('📡 API Response status:', response.status)
      console.log('📡 API Response ok:', response.ok)
      
      if (response.ok) {
        const data = await response.json()
        console.log('📦 API Response data:', data)
        const aiTitle = data.choices[0]?.message?.content?.trim()
        console.log('🎯 AI Generated Title:', aiTitle)
        if (aiTitle && aiTitle.length > 0) {
          console.log('✅ Using AI title:', aiTitle)
          return aiTitle
        }
      } else {
        const errorText = await response.text()
        console.log('❌ API Error Response:', errorText)
      }
    } catch (error) {
      console.log('❌ AI title generation failed, using fallback:', error)
    }
    
    console.log('🔄 Falling back to keyword-based title')
    const fallbackTitle = generateFallbackTitle(content)
    console.log('📝 Fallback title:', fallbackTitle)
    return fallbackTitle
  }

  // Generate AI-powered tag suggestions
  const generateTagSuggestions = async (content: string): Promise<string[]> => {
    if (!content.trim()) return []
    
    try {
      // Extract the first user message for context
      const userMessages = content.split('\n')
        .filter(line => line.includes('👤 You:') || line.includes('You:'))
        .map(line => line.replace(/👤 You:\s*/, '').replace(/You:\s*/, '').trim())
        .filter(msg => msg.length > 0)
      
      const firstMessage = userMessages[0] || content.substring(0, 300)
      
      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${import.meta.env.VITE_OPENAI_API_KEY}`
        },
        body: JSON.stringify({
          model: 'gpt-3.5-turbo',
          messages: [
            {
              role: 'system',
              content: 'Analyze the following conversation and suggest 3-5 relevant tags that categorize the main topics discussed. Tags should be:\n- Single words or short phrases (2-3 words max)\n- Specific and descriptive\n- Relevant to the conversation content\n- Use title case (e.g., "Machine Learning", "Travel Planning")\n\nReturn only the tags, separated by commas, no explanations or formatting.'
            },
            {
              role: 'user',
              content: `User's message: "${firstMessage}"`
            }
          ],
          max_tokens: 50,
          temperature: 0.3
        })
      })
      
      if (response.ok) {
        const data = await response.json()
        const tagString = data.choices[0]?.message?.content?.trim()
        
        if (tagString) {
          return tagString.split(',').map((tag: string) => tag.trim()).filter((tag: string) => tag.length > 0)
        }
      }
    } catch (error) {
      console.log('AI tag generation failed:', error)
    }
    
    return []
  }




  
  // Fallback title generation (original logic)
  const generateFallbackTitle = (content: string): string => {
    const userMessages = content.split('\n')
      .filter(line => line.includes('👤 You:') || line.includes('You:'))
      .map(line => line.replace(/👤 You:\s*/, '').replace(/You:\s*/, '').trim())
      .filter(msg => msg.length > 0)
    
    if (userMessages.length === 0) {
      return 'Conversation'
    }
    
    const firstMessage = userMessages[0]
    const topics = extractMainTopics(firstMessage)
    
    if (topics.length > 0) {
      return topics.join(' and ')
    }
    
    // Clean up the first message
    let title = firstMessage
      .replace(/https?:\/\/[^\s]+/g, '')
      .replace(/^(my|i|we|she|he|they|it)\s+/i, '')
      .replace(/^(fiance|fiancé|fiancée|wife|husband|girlfriend|boyfriend)\s+/i, '')
      .replace(/^(is|are|was|were|will|would|should|can|could|may|might)\s+/i, '')
      .replace(/^(a|an|the)\s+/i, '')
      .replace(/^(what|how|why|when|where|can|could|is|are|do|does|will|would|should|may|might)\s+/i, '')
      .replace(/\s+/g, ' ')
      .trim()
    
    if (title.length > 50) {
      title = title.substring(0, 50).trim() + '...'
    }
    
    return title || 'Conversation'
  }
  
  // Extract main topics from user message
  const extractMainTopics = (text: string): string[] => {
    const topics: string[] = []
    const lowerText = text.toLowerCase()
    
    // Health & Medical topics
    if (lowerText.includes('diet soda') || lowerText.includes('artificial sweetener')) {
      topics.push('Diet Soda')
    }
    if (lowerText.includes('diabetes') || lowerText.includes('type 2')) {
      topics.push('Diabetes')
    }
    if (lowerText.includes('workout') || lowerText.includes('exercise') || lowerText.includes('gym')) {
      topics.push('Workout')
    }
    if (lowerText.includes('tired') || lowerText.includes('fatigue') || lowerText.includes('sleepy')) {
      topics.push('Fatigue')
    }
    if (lowerText.includes('caffeine') || lowerText.includes('coffee')) {
      topics.push('Caffeine')
    }
    if (lowerText.includes('supplement')) {
      topics.push('Supplements')
    }
    
    // Technology topics
    if (lowerText.includes('earphone') || lowerText.includes('headphone') || lowerText.includes('audio')) {
      topics.push('Earphones')
    }
    if (lowerText.includes('best') && lowerText.includes('under')) {
      topics.push('Product Recommendations')
    }
    
    // Travel & Lifestyle topics
    if (lowerText.includes('summer') && lowerText.includes('bucket list')) {
      topics.push('Summer Activities')
    }
    if (lowerText.includes('india') || lowerText.includes('indian')) {
      topics.push('India')
    }
    
    // Enhanced Travel Detection
    if (lowerText.includes('dubai')) {
      topics.push('Dubai')
    }
    if (lowerText.includes('abu dhabi')) {
      topics.push('Abu Dhabi')
    }
    if (lowerText.includes('party') || lowerText.includes('club') || lowerText.includes('nightlife')) {
      topics.push('Party')
    }
    if (lowerText.includes('yacht') || lowerText.includes('boat')) {
      topics.push('Yacht')
    }
    if (lowerText.includes('budget') || lowerText.includes('cost') || lowerText.includes('price')) {
      topics.push('Budget Planning')
    }
    if (lowerText.includes('trip') || lowerText.includes('travel') || lowerText.includes('vacation')) {
      topics.push('Trip Planning')
    }
    if (lowerText.includes('shopping')) {
      topics.push('Shopping')
    }
    if (lowerText.includes('booze') || lowerText.includes('drinking') || lowerText.includes('alcohol')) {
      topics.push('Nightlife')
    }
    
    // Remove duplicates and return
    return [...new Set(topics)]
  }

  const addNote = async () => {
    if (!newContent.trim()) return

    const tags = newTags
      .split(',')
      .map(tag => tag.trim())
      .filter(tag => tag.length > 0)

    const title = newTitle.trim() || await generateTitle(newContent)

    const newNote: Note = {
      id: Date.now().toString(),
      title,
      content: newContent.trim(),
      tags,
      date: new Date().toLocaleDateString(),
      type: 'note',
      createdAt: new Date()
    }

    if (user) {
      try {
        const notesRef = collection(db, 'notes')
        // Use our generated id as the Firestore document id for easy delete
        await setDoc(doc(notesRef, newNote.id), { ...newNote, userId: user.uid })
      } catch (e) {
        // In a real app, show a toast. For now, silently ignore.
      }
    } else {
    setNotes([newNote, ...notes])
    }
    setNewTitle('')
    setNewContent('')
    setNewTags('')
    setShowAddForm(false)
  }

  const deleteNote = async (id: string) => {
    // Show confirmation dialog
    const confirmed = window.confirm(
      'Are you sure you want to delete this conversation? This action cannot be undone.'
    )
    
    if (!confirmed) {
      return // User cancelled the deletion
    }
    
    if (user) {
      try {
        await deleteDoc(doc(collection(db, 'notes'), id))
      } catch (e) {
        // ignore for now
      }
    } else {
    setNotes(notes.filter(note => note.id !== id))
    }
    setShowModal(false)
    setSelectedNote(null)
  }

  const openModal = (note: Note) => {
    setSelectedNote(note)
    setShowModal(true)
    setEditingTitle(false)
    setEditTitle(note.title)
  }

  const closeModal = () => {
    setShowModal(false)
    setSelectedNote(null)
    setEditingTitle(false)
    setEditTitle('')
    setNewComment('')
    setEditingComment(null)
    setEditCommentText('')
    setEditingTags(false)
    setNewTag('')
  }

  // Start editing title
  const startEditingTitle = () => {
    if (selectedNote) {
      setEditTitle(selectedNote.title)
      setEditingTitle(true)
    }
  }

  // Save edited title
  const saveEditedTitle = async () => {
    if (!selectedNote || !editTitle.trim()) return

    const updatedNote = { ...selectedNote, title: editTitle.trim() }

    if (user) {
      try {
        const notesRef = collection(db, 'notes')
        await setDoc(doc(notesRef, selectedNote.id), { ...updatedNote, userId: user.uid })
        // Update local state
        setNotes(notes.map(note => note.id === selectedNote.id ? updatedNote : note))
        setSelectedNote(updatedNote)
      } catch (e) {
        console.error('Error updating title:', e)
      }
    } else {
      // Update local state
      setNotes(notes.map(note => note.id === selectedNote.id ? updatedNote : note))
      setSelectedNote(updatedNote)
    }

    setEditingTitle(false)
    setEditTitle('')
  }

  // Cancel editing title
  const cancelEditingTitle = () => {
    setEditingTitle(false)
    setEditTitle('')
  }

  // Comment management functions
  const addComment = async () => {
    if (!selectedNote || !newComment.trim()) return

    const comment: Comment = {
      id: Date.now().toString(),
      text: newComment.trim(),
      timestamp: new Date(),
      author: user?.displayName || user?.email || 'Anonymous'
    }

    const updatedNote = {
      ...selectedNote,
      comments: [...(selectedNote.comments || []), comment]
    }

    setNotes(prev => prev.map(note => note.id === selectedNote.id ? updatedNote : note))
    setSelectedNote(updatedNote)
    setNewComment('')

    // Save to Firebase if user is authenticated
    if (user) {
      try {
        await setDoc(doc(db, 'notes', selectedNote.id), updatedNote)
      } catch (error) {
        console.error('Error saving comment to Firebase:', error)
      }
    }
  }

  const startEditingComment = (commentId: string, currentText: string) => {
    setEditingComment(commentId)
    setEditCommentText(currentText)
  }

  const saveEditedComment = async () => {
    if (!selectedNote || !editingComment || !editCommentText.trim()) return

    const updatedNote = {
      ...selectedNote,
      comments: selectedNote.comments?.map(comment => 
        comment.id === editingComment 
          ? { ...comment, text: editCommentText.trim() }
          : comment
      ) || []
    }

    setNotes(prev => prev.map(note => note.id === selectedNote.id ? updatedNote : note))
    setSelectedNote(updatedNote)
    setEditingComment(null)
    setEditCommentText('')

    // Save to Firebase if user is authenticated
    if (user) {
      try {
        await setDoc(doc(db, 'notes', selectedNote.id), updatedNote)
      } catch (error) {
        console.error('Error saving edited comment to Firebase:', error)
      }
    }
  }

  const cancelEditingComment = () => {
    setEditingComment(null)
    setEditCommentText('')
  }

  const deleteComment = async (commentId: string) => {
    if (!selectedNote) return

    // Show confirmation dialog
    const confirmed = window.confirm(
      'Are you sure you want to delete this comment? This action cannot be undone.'
    )
    
    if (!confirmed) {
      return // User cancelled the deletion
    }

    const updatedNote = {
      ...selectedNote,
      comments: selectedNote.comments?.filter(comment => comment.id !== commentId) || []
    }

    setNotes(prev => prev.map(note => note.id === selectedNote.id ? updatedNote : note))
    setSelectedNote(updatedNote)

    // Save to Firebase if user is authenticated
    if (user) {
      try {
        await setDoc(doc(db, 'notes', selectedNote.id), updatedNote)
      } catch (error) {
        console.error('Error saving comment deletion to Firebase:', error)
      }
    }
  }

  // Tag editing functions
  const addTag = async () => {
    if (!selectedNote || !newTag.trim()) return

    const tagToAdd = newTag.trim().toLowerCase()
    if (selectedNote.tags.includes(tagToAdd)) return // Don't add duplicates

    const updatedNote = {
      ...selectedNote,
      tags: [...selectedNote.tags, tagToAdd]
    }

    setNotes(prev => prev.map(note => note.id === selectedNote.id ? updatedNote : note))
    setSelectedNote(updatedNote)
    setNewTag('')

    // Save to Firebase if user is authenticated
    if (user) {
      try {
        await setDoc(doc(db, 'notes', selectedNote.id), updatedNote)
      } catch (error) {
        console.error('Error saving tag to Firebase:', error)
      }
    }
  }

  const removeTag = async (tagToRemove: string) => {
    if (!selectedNote) return

    const updatedNote = {
      ...selectedNote,
      tags: selectedNote.tags.filter(tag => tag !== tagToRemove)
    }

    setNotes(prev => prev.map(note => note.id === selectedNote.id ? updatedNote : note))
    setSelectedNote(updatedNote)

    // Save to Firebase if user is authenticated
    if (user) {
      try {
        await setDoc(doc(db, 'notes', selectedNote.id), updatedNote)
      } catch (error) {
        console.error('Error saving tag removal to Firebase:', error)
      }
    }
  }

  const startEditingTags = () => {
    setEditingTags(true)
  }

  const cancelEditingTags = () => {
    setEditingTags(false)
    setNewTag('')
    setTagSuggestions([])
    setShowTagSuggestionsDropdown(false)
  }

  // Find similar tags
  const findSimilarTags = (input: string) => {
    console.log('Finding similar tags for:', input)
    console.log('All notes:', notes.length)
    
    if (!input.trim() || input.length < 2) {
      setTagSuggestions([])
      setShowTagSuggestionsDropdown(false)
      return
    }

    const allTags = notes.flatMap(note => note.tags)
    const uniqueTags = [...new Set(allTags)]
    
    console.log('All tags found:', allTags)
    console.log('Unique tags:', uniqueTags)
    
    const similarTags = uniqueTags.filter(tag => {
      const tagLower = tag.toLowerCase()
      const inputLower = input.toLowerCase()
      return (
        tagLower.includes(inputLower) || 
        inputLower.includes(tagLower) ||
        tagLower.startsWith(inputLower)
      ) && tagLower !== inputLower
    }).slice(0, 5) // Show max 5 suggestions

    console.log('Similar tags found:', similarTags)
    
    // If no similar tags found, show some common suggestions
    if (similarTags.length === 0 && uniqueTags.length === 0) {
      const commonTags = ['work', 'personal', 'project', 'idea', 'meeting', 'research', 'learning', 'important']
      const filteredCommon = commonTags.filter(tag => 
        tag.toLowerCase().includes(input.toLowerCase()) && 
        tag.toLowerCase() !== input.toLowerCase()
      ).slice(0, 3)
      
      console.log('Using common tags:', filteredCommon)
      setTagSuggestions(filteredCommon)
      setShowTagSuggestionsDropdown(filteredCommon.length > 0)
    } else {
      setTagSuggestions(similarTags)
      setShowTagSuggestionsDropdown(similarTags.length > 0)
    }
  }

  const selectTagSuggestion = (tag: string) => {
    setNewTag(tag)
    setTagSuggestions([])
    setShowTagSuggestionsDropdown(false)
  }


  const handleTagClick = (tag: string) => {
    setActiveTagFilter(activeTagFilter === tag ? '' : tag)
  }

  const handleTagInput = (value: string) => {
    setNewTags(value)
    // Show suggestions if there's text and we're not at the end of a comma
    const lastCommaIndex = value.lastIndexOf(',')
    const currentTag = lastCommaIndex >= 0 ? value.substring(lastCommaIndex + 1).trim() : value.trim()
    setShowTagSuggestions(currentTag.length > 0)
  }

  const selectTagSuggestionOld = (tag: string) => {
    const currentTags = newTags.split(',').map(t => t.trim()).filter(t => t.length > 0)
    if (!currentTags.includes(tag)) {
      const lastCommaIndex = newTags.lastIndexOf(',')
      if (lastCommaIndex >= 0) {
        // Replace the current partial tag with the selected one
        const beforeComma = newTags.substring(0, lastCommaIndex + 1)
        setNewTags(beforeComma + ' ' + tag)
      } else {
        // No comma found, replace the entire input
        setNewTags(tag)
      }
    }
    setShowTagSuggestions(false)
  }

  // Advanced filtering and sorting logic
  const filteredNotes = notes.filter(note => {
    const searchLower = searchTerm.toLowerCase()
    
    // Text search
    const matchesSearch = (
      note.title.toLowerCase().includes(searchLower) ||
      note.content.toLowerCase().includes(searchLower) ||
      note.tags.some(tag => tag.toLowerCase().includes(searchLower))
    )
    
    // Legacy tag filter (for backward compatibility)
    const matchesLegacyTagFilter = !activeTagFilter || note.tags.includes(activeTagFilter)
    
    // Date range filter
    const matchesDateRange = (() => {
      if (!dateRange.start && !dateRange.end) return true
      
      const noteDate = note.createdAt ? new Date(note.createdAt) : new Date(note.date)
      const startDate = dateRange.start ? new Date(dateRange.start) : null
      const endDate = dateRange.end ? new Date(dateRange.end) : null
      
      if (startDate && noteDate < startDate) return false
      if (endDate && noteDate > endDate) return false
      return true
    })()
    
    // Content type filter
    const matchesContentType = contentTypeFilter === 'all' || note.type === contentTypeFilter
    
    // Advanced tag filter (multiple tags)
    const matchesAdvancedTagFilter = selectedTags.length === 0 || 
      selectedTags.every(selectedTag => note.tags.includes(selectedTag))
    
    return matchesSearch && matchesLegacyTagFilter && matchesDateRange && 
           matchesContentType && matchesAdvancedTagFilter
  }).sort((a, b) => {
    // Sorting logic
    switch (sortBy) {
      case 'title':
        return sortOrder === 'asc' 
          ? a.title.localeCompare(b.title)
          : b.title.localeCompare(a.title)
      case 'relevance':
        // Simple relevance: exact title matches first, then partial matches
        const aRelevance = a.title.toLowerCase().includes(searchTerm.toLowerCase()) ? 2 : 1
        const bRelevance = b.title.toLowerCase().includes(searchTerm.toLowerCase()) ? 2 : 1
        return sortOrder === 'asc' 
          ? aRelevance - bRelevance
          : bRelevance - aRelevance
      case 'date':
      default:
        const aDate = a.createdAt ? new Date(a.createdAt) : new Date(a.date)
        const bDate = b.createdAt ? new Date(b.createdAt) : new Date(b.date)
        return sortOrder === 'asc' 
          ? aDate.getTime() - bDate.getTime()
          : bDate.getTime() - aDate.getTime()
    }
  })

  // Get the current tag being typed
  const getCurrentTagInput = (): string => {
    const lastCommaIndex = newTags.lastIndexOf(',')
    return lastCommaIndex >= 0 ? newTags.substring(lastCommaIndex + 1).trim() : newTags.trim()
  }

  // Get existing tags that match the current input
  const availableTags = getAllTags().filter(tag => {
    const currentInput = getCurrentTagInput().toLowerCase()
    const existingTags = newTags.split(',').map(t => t.trim().toLowerCase())
    
    return tag.toLowerCase().includes(currentInput) && 
           !existingTags.includes(tag.toLowerCase()) &&
           currentInput.length > 0
  })

  // Helper functions for advanced filtering
  const clearAllFilters = () => {
    setDateRange({start: '', end: ''})
    setContentTypeFilter('all')
    setSelectedTags([])
    setActiveTagFilter('')
    setSearchTerm('')
  }

  const toggleTagFilter = (tag: string) => {
    setSelectedTags(prev => 
      prev.includes(tag) 
        ? prev.filter((t: string) => t !== tag)
        : [...prev, tag]
    )
  }

  const getFilterSummary = () => {
    const filters = []
    if (dateRange.start || dateRange.end) filters.push('Date range')
    if (contentTypeFilter !== 'all') filters.push(`Type: ${contentTypeFilter}`)
    if (selectedTags.length > 0) filters.push(`${selectedTags.length} tags`)
    if (activeTagFilter) filters.push(`Tag: ${activeTagFilter}`)
    return filters
  }

  // Handle AI tag suggestions
  const handleGenerateTags = async () => {
    if (!importText.trim()) return
    
    setIsGeneratingTags(true)
    try {
      const suggestions = await generateTagSuggestions(importText)
      setSuggestedTags(suggestions)
      setShowAITagSuggestions(true)
    } catch (error) {
      console.error('Error generating tag suggestions:', error)
    } finally {
      setIsGeneratingTags(false)
    }
  }

  const acceptTagSuggestion = (tag: string) => {
    const currentTags = newTags.split(',').map(t => t.trim()).filter(t => t.length > 0)
    if (!currentTags.includes(tag)) {
      const newTagList = currentTags.length > 0 ? `${currentTags.join(', ')}, ${tag}` : tag
      setNewTags(newTagList)
    }
    setSuggestedTags(prev => prev.filter(t => t !== tag))
  }

  const rejectTagSuggestion = (tag: string) => {
    setSuggestedTags(prev => prev.filter(t => t !== tag))
  }

  const acceptAllSuggestions = () => {
    const currentTags = newTags.split(',').map(t => t.trim()).filter(t => t.length > 0)
    const newTagList = [...currentTags, ...suggestedTags].join(', ')
    setNewTags(newTagList)
    setSuggestedTags([])
    setShowAITagSuggestions(false)
  }

  // Smart conversation parser
  const parseConversation = (text: string): {role: string, content: string}[] => {
    const conversation: {role: string, content: string}[] = []
    
    // Split by multiple patterns to handle back-and-forth conversations
    const lines = text.split('\n').filter(line => line.trim())
    
    let currentRole = ''
    let currentContent = ''
    
    for (const line of lines) {
      const trimmedLine = line.trim()
      
      // Detect user messages
      if (trimmedLine.match(/^(You said:|You:)/i)) {
        // Save previous message if exists
        if (currentRole && currentContent) {
          conversation.push({ role: currentRole, content: currentContent.trim() })
        }
        
        currentRole = 'user'
        currentContent = trimmedLine.replace(/^(You said:|You:)\s*/i, '')
      }
      // Detect ChatGPT messages
      else if (trimmedLine.match(/^(ChatGPT said:|ChatGPT:)/i)) {
        // Save previous message if exists
        if (currentRole && currentContent) {
          conversation.push({ role: currentRole, content: currentContent.trim() })
        }
        
        currentRole = 'assistant'
        currentContent = trimmedLine.replace(/^(ChatGPT said:|ChatGPT:)\s*/i, '')
      }
      // Continue current message
      else if (currentRole && trimmedLine.length > 0) {
        currentContent += '\n' + trimmedLine
      }
      // If no role detected yet, assume it's the first user message
      else if (!currentRole && trimmedLine.length > 0) {
        currentRole = 'user'
        currentContent = trimmedLine
      }
    }
    
    // Add the last message
    if (currentRole && currentContent) {
      conversation.push({ role: currentRole, content: currentContent.trim() })
    }
    
    return conversation
  }

  // Handle import text change
  const handleImportTextChange = (text: string) => {
    setImportText(text)
    if (text.trim()) {
      const parsed = parseConversation(text)
      setParsedConversation(parsed)
    } else {
      setParsedConversation([])
    }
  }

  // Import conversation
  const importConversation = async () => {
    if (parsedConversation.length === 0) return

    // Format the conversation for display
    const formattedContent = parsedConversation.map(msg => 
      `${msg.role === 'user' ? '👤 You' : '🤖 ChatGPT'}: ${msg.content}`
    ).join('\n\n')

    const tags = newTags
      .split(',')
      .map(tag => tag.trim())
      .filter(tag => tag.length > 0)

    // Generate title (AI-powered or fallback)
    const title = newTitle.trim() || await generateTitle(formattedContent)

    const newNote: Note = {
      id: Date.now().toString(),
      title,
      content: formattedContent,
      tags,
      date: new Date().toLocaleDateString(),
      type: 'conversation',
      createdAt: new Date()
    }

    if (user) {
      try {
        const notesRef = collection(db, 'notes')
        setDoc(doc(notesRef, newNote.id), { ...newNote, userId: user.uid })
      } catch (e) {
        // Handle error silently for now
      }
    } else {
      setNotes([newNote, ...notes])
    }

    // Reset form
    setNewTitle('')
    setNewTags('')
    setImportText('')
    setParsedConversation([])
    setShowImportForm(false)
  }

  // Format content to preserve line breaks and handle conversations
  const formatContent = (content: string) => {
    // Check if this is a conversation (contains role indicators)
    if (content.includes('👤 You:') || content.includes('🤖 ChatGPT:')) {
      const lines = content.split('\n')
      const messages: React.JSX.Element[] = []
      let currentMessage = ''
      let currentRole = ''
      
      for (const line of lines) {
        if (line.includes('👤 You:') || line.includes('🤖 ChatGPT:')) {
          // Save previous message if exists
          if (currentMessage && currentRole) {
            messages.push(
              <div key={messages.length} className={`conversation-message ${currentRole}`}>
                <div className="conversation-message-role">
                  {currentRole === 'user' ? '👤 You' : '🤖 ChatGPT'}
                </div>
                <div className="conversation-message-content">
                  {currentMessage.trim()}
                </div>
              </div>
            )
          }
          
          // Start new message
          if (line.includes('👤 You:')) {
            currentRole = 'user'
            currentMessage = line.replace('👤 You:', '').trim()
          } else if (line.includes('🤖 ChatGPT:')) {
            currentRole = 'assistant'
            currentMessage = line.replace('🤖 ChatGPT:', '').trim()
          }
        } else if (currentRole && line.trim()) {
          // Continue current message
          currentMessage += '\n' + line
        }
      }
      
      // Add the last message
      if (currentMessage && currentRole) {
        messages.push(
          <div key={messages.length} className={`conversation-message ${currentRole}`}>
            <div className="conversation-message-role">
              {currentRole === 'user' ? '👤 You' : '🤖 ChatGPT'}
            </div>
            <div className="conversation-message-content">
              {currentMessage.trim()}
            </div>
          </div>
        )
      }
      
      return messages
    }
    
    // Regular content formatting
    return content.split('\n').map((line, index) => (
      <span key={index}>
        {line}
        {index < content.split('\n').length - 1 && <br />}
      </span>
    ))
  }

  return (
    <div className="app">
      <header className="header">
        <div className="header-content">
          <div className="auth-section">
            {user ? (
              <>
                <span className="user-info">Signed in as {user.displayName || user.email}</span>
                <button onClick={() => signOut(auth)} className="sign-out-button">Sign out</button>
              </>
            ) : (
              <button onClick={() => signInWithPopup(auth, googleProvider)} className="sign-in-button">Sign in with Google</button>
            )}
          </div>
        </div>
      </header>

      <div className="title-section">
        <h1>AI Archive</h1>
        <p style={{ fontStyle: 'italic' }}>Conversations worth keeping</p>
      </div>

      <div className="search-section">
        <div className="search-and-filter-row">
        <input
          type="text"
          placeholder="Search your saved conversations..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="search-input"
        />
          <button 
            onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
            className="filter-toggle-btn"
          >
            🔽 Filter
          </button>
        </div>
        
        {getFilterSummary().length > 0 && (
          <div className="active-filters-summary">
            <span>Active: {getFilterSummary().join(', ')}</span>
            <button onClick={clearAllFilters} className="clear-all-filters-btn">
              Clear All
            </button>
          </div>
        )}
      </div>

      <div className="action-buttons-section">
        <button 
          onClick={() => setShowImportForm(!showImportForm)}
          className="import-button"
        >
          {showImportForm ? 'Cancel' : '+ Add New Chat'}
        </button>
        <button 
          onClick={() => setShowAddForm(!showAddForm)}
          className="add-button"
        >
          {showAddForm ? 'Cancel' : 'Add Notes'}
        </button>
      </div>

      {showAdvancedFilters && (
        <div className="advanced-filters">
          <div className="filter-row">
            <div className="filter-group">
              <label>Date Range:</label>
              <div className="date-inputs">
                <input
                  type="date"
                  value={dateRange.start}
                  onChange={(e) => setDateRange(prev => ({...prev, start: e.target.value}))}
                  placeholder="Start date"
                />
                <span>to</span>
                <input
                  type="date"
                  value={dateRange.end}
                  onChange={(e) => setDateRange(prev => ({...prev, end: e.target.value}))}
                  placeholder="End date"
                />
              </div>
            </div>

            <div className="filter-group">
              <label>Content Type:</label>
              <select 
                value={contentTypeFilter} 
                onChange={(e) => setContentTypeFilter(e.target.value as any)}
                className="content-type-select"
              >
                <option value="all">All Types</option>
                <option value="conversation">Conversations</option>
                <option value="note">Notes</option>
              </select>
            </div>

            <div className="filter-group">
              <label>Sort By:</label>
              <div className="sort-controls">
                <select 
                  value={sortBy} 
                  onChange={(e) => setSortBy(e.target.value as any)}
                  className="sort-select"
                >
                  <option value="date">Date</option>
                  <option value="title">Title</option>
                  <option value="relevance">Relevance</option>
                </select>
                <button 
                  onClick={() => setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc')}
                  className="sort-order-btn"
                >
                  {sortOrder === 'asc' ? '↑' : '↓'}
                </button>
              </div>
            </div>
          </div>

          <div className="filter-row">
            <div className="filter-group">
              <label>Filter by Tags:</label>
              <div className="tag-filters">
                {getAllTags().slice(0, 10).map(tag => (
                  <button
                    key={tag}
                    onClick={() => toggleTagFilter(tag)}
                    className={`tag-filter-btn ${selectedTags.includes(tag) ? 'active' : ''}`}
                  >
                    {tag} {selectedTags.includes(tag) ? '✓' : ''}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTagFilter && (
        <div className="active-filter">
          <span>Filtering by: <strong>{activeTagFilter}</strong></span>
          <button onClick={() => setActiveTagFilter('')} className="clear-filter">
            Clear Filter
          </button>
        </div>
      )}

      {showAddForm && (
        <div className="add-form">
          <h3>Add Notes</h3>
          <div className="form-group">
            <label>Title (optional - will auto-generate from content):</label>
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Enter a title or leave blank to auto-generate"
            />
          </div>
          <div className="form-group">
            <label>Chat Content:</label>
            <textarea
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              placeholder="Paste your ChatGPT conversation here..."
              rows={8}
            />
          </div>
          <div className="form-group">
            <label>Tags (comma-separated):</label>
            <div className="tag-input-container">
              <input
                type="text"
                value={newTags}
                onChange={(e) => handleTagInput(e.target.value)}
                placeholder="e.g., coding, productivity, learning"
                onFocus={() => setShowTagSuggestions(getCurrentTagInput().length > 0)}
                onBlur={() => setTimeout(() => setShowTagSuggestions(false), 200)}
              />
              {showTagSuggestions && availableTags.length > 0 && (
                <div className="tag-suggestions">
                  {availableTags.map(tag => (
                    <button
                      key={tag}
                      onClick={() => selectTagSuggestionOld(tag)}
                      className="tag-suggestion"
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
          <button onClick={addNote} className="save-button">
            Save Chat
          </button>
        </div>
      )}

      {showImportForm && (
        <div className="import-form">
          <h3>Add New Chat</h3>
          <div className="form-group">
            <label>Title (optional - will auto-generate from content):</label>
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Enter a title or leave blank to auto-generate"
            />
          </div>
          <div className="form-group">
            <label>Paste your ChatGPT conversation:</label>
            <textarea
              value={importText}
              onChange={(e) => handleImportTextChange(e.target.value)}
              placeholder="Paste the entire ChatGPT conversation here. The app will automatically detect who said what..."
              rows={20}
              style={{ minHeight: '400px', resize: 'vertical' }}
            />
          </div>
          
          {parsedConversation.length > 0 && (
            <div className="conversation-preview">
              <h4>Preview ({parsedConversation.length} messages):</h4>
              <div className="preview-content">
                {parsedConversation.map((msg, index) => (
                  <div key={index} className={`message ${msg.role}`}>
                    <span className="message-role">
                      {msg.role === 'user' ? '👤 You' : '🤖 ChatGPT'}:
                    </span>
                    <span className="message-content">{msg.content}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="form-group">
            <label>Tags (comma-separated):</label>
            <div className="tag-input-container">
              <input
                type="text"
                value={newTags}
                onChange={(e) => handleTagInput(e.target.value)}
                placeholder="e.g., coding, productivity, learning"
                onFocus={() => setShowTagSuggestions(getCurrentTagInput().length > 0)}
                onBlur={() => setTimeout(() => setShowTagSuggestions(false), 200)}
              />
              {showTagSuggestions && availableTags.length > 0 && (
                <div className="tag-suggestions">
                  {availableTags.map(tag => (
                    <button
                      key={tag}
                      onClick={() => selectTagSuggestionOld(tag)}
                      className="tag-suggestion"
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              )}
            </div>
            
            {/* AI Tag Suggestions */}
            <div className="ai-tag-suggestions">
              <div className="ai-tag-header">
                <button 
                  onClick={handleGenerateTags}
                  disabled={!importText.trim() || isGeneratingTags}
                  className="generate-tags-btn"
                >
                  {isGeneratingTags ? '🤖 Generating...' : '🤖 Generate AI Tags'}
                </button>
                {suggestedTags.length > 0 && (
                  <button 
                    onClick={acceptAllSuggestions}
                    className="accept-all-btn"
                  >
                    Accept All
                  </button>
                )}
              </div>
              
              {showAITagSuggestions && suggestedTags.length > 0 && (
                <div className="suggested-tags">
                  <h4>AI Suggested Tags:</h4>
                  <div className="suggested-tags-list">
                    {suggestedTags.map(tag => (
                      <div key={tag} className="suggested-tag-item">
                        <span className="suggested-tag">{tag}</span>
                        <button 
                          onClick={() => acceptTagSuggestion(tag)}
                          className="accept-tag-btn"
                          title="Add to tags"
                        >
                          ✓
                        </button>
                        <button 
                          onClick={() => rejectTagSuggestion(tag)}
                          className="reject-tag-btn"
                          title="Dismiss"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
          <button 
            onClick={importConversation} 
            className="save-button"
            disabled={parsedConversation.length === 0}
          >
            Import Conversation
          </button>
        </div>
      )}

      <div className="notes-container">
        {filteredNotes.length === 0 ? (
          <div className="empty-state">
            {searchTerm || activeTagFilter ? 'No entries found matching your search.' : 'No saved chats yet. Add your first ChatGPT conversation!'}
          </div>
        ) : (
          filteredNotes.map(note => (
            <div key={note.id} className="note-card" onClick={() => openModal(note)}>
              <div className="note-header">
                <span className="note-date">{note.date}</span>
                <div className="note-indicators">
                  {note.type === 'conversation' && (
                    <span className="conversation-type-indicator" title="Conversation">
                      💬
                    </span>
                  )}
                  {note.comments && note.comments.length > 0 && (
                    <span className="comment-indicator" title={`${note.comments.length} comment${note.comments.length > 1 ? 's' : ''}`}>
                      💬 {note.comments.length}
                    </span>
                  )}
                </div>
              </div>
              <div className="note-content">
                <h3 className="note-title">{note.title}</h3>
                <p className="note-text">
                  {note.content.length > 200 
                    ? note.content.substring(0, 200) + '...' 
                    : note.content
                  }
                </p>
              </div>
              {note.tags.length > 0 && (
                <div className="note-tags">
                  {note.tags.map(tag => (
                    <span 
                      key={tag} 
                      className={`tag ${activeTagFilter === tag ? 'active' : ''}`}
                      onClick={(e) => {
                        e.stopPropagation()
                        handleTagClick(tag)
                      }}
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Modal */}
      {showModal && selectedNote && (
        <div className="modal-overlay" onClick={closeModal}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              {editingTitle ? (
                <div className="title-edit-container">
                  <input
                    type="text"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="title-edit-input"
                    autoFocus
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') saveEditedTitle()
                      if (e.key === 'Escape') cancelEditingTitle()
                    }}
                  />
                  <div className="title-edit-buttons">
                    <button onClick={saveEditedTitle} className="save-title-btn">Save</button>
                    <button onClick={cancelEditingTitle} className="cancel-title-btn">Cancel</button>
                  </div>
                </div>
              ) : (
                <div className="title-display-container">
              <h2>{selectedNote.title}</h2>
                  <button onClick={startEditingTitle} className="edit-title-btn" title="Edit title">
                    ✏️
                  </button>
                </div>
              )}
              <button onClick={closeModal} className="close-button">×</button>
            </div>
            <div className="modal-content">
              <div className="modal-main-content">
                <div className="modal-text">
                  {formatContent(selectedNote.content)}
                </div>
              </div>
              
              {/* Comments Sidebar */}
              <div className="modal-sidebar">
                <div className="comments-section">
              <div className="comments-header">
                <h3>💬 Comments & Annotations</h3>
                <span className="comment-count">
                  {selectedNote.comments?.length || 0} comment{(selectedNote.comments?.length || 0) !== 1 ? 's' : ''}
                </span>
              </div>
              
              {/* Add Comment Form */}
              <div className="add-comment-form">
                <textarea
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                      e.preventDefault()
                      addComment()
                    }
                  }}
                  placeholder="Add a comment or annotation... (Ctrl+Enter to save)"
                  className="comment-input"
                  rows={3}
                />
                <button 
                  onClick={addComment}
                  disabled={!newComment.trim()}
                  className="add-comment-btn"
                >
                  Add Comment
                </button>
              </div>
              
              {/* Comments List */}
              {selectedNote.comments && selectedNote.comments.length > 0 && (
                <div className="comments-list">
                  {selectedNote.comments.map(comment => (
                    <div key={comment.id} className="comment-item">
                      {editingComment === comment.id ? (
                        <div className="edit-comment-form">
                          <textarea
                            value={editCommentText}
                            onChange={(e) => setEditCommentText(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                                e.preventDefault()
                                saveEditedComment()
                              } else if (e.key === 'Escape') {
                                cancelEditingComment()
                              }
                            }}
                            className="edit-comment-input"
                            rows={2}
                          />
                          <div className="edit-comment-buttons">
                            <button 
                              onClick={saveEditedComment}
                              className="save-comment-btn"
                            >
                              Save
                            </button>
                            <button 
                              onClick={cancelEditingComment}
                              className="cancel-comment-btn"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="comment-content">
                          <div className="comment-text">{comment.text}</div>
                          <div className="comment-meta">
                            <span className="comment-author">{comment.author}</span>
                            <span className="comment-timestamp">
                              {comment.timestamp.toLocaleDateString()} at {comment.timestamp.toLocaleTimeString()}
                            </span>
                            <div className="comment-actions">
                              <button 
                                onClick={() => startEditingComment(comment.id, comment.text)}
                                className="edit-comment-btn"
                                title="Edit comment"
                              >
                                ✏️
                              </button>
                              <button 
                                onClick={() => deleteComment(comment.id)}
                                className="delete-comment-btn"
                                title="Delete comment"
                              >
                                🗑️
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
                </div>
                
                {/* Tags Section */}
                <div className="sidebar-tags">
                  <div className="sidebar-tags-header">
                    <h4>🏷️ Tags</h4>
                    <button 
                      onClick={startEditingTags}
                      className="edit-tags-btn"
                      title="Edit tags"
                    >
                      ✏️
                    </button>
                  </div>
                  
                  {editingTags ? (
                    <div className="tag-editing-form">
                      <div className="add-tag-form">
                        <div className="tag-input-container">
                          <input
                            type="text"
                            value={newTag}
                            onChange={(e) => {
                              console.log('Tag input changed:', e.target.value)
                              setNewTag(e.target.value)
                              findSimilarTags(e.target.value)
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault()
                                addTag()
                              } else if (e.key === 'Escape') {
                                cancelEditingTags()
                              } else if (e.key === 'ArrowDown' && showTagSuggestionsDropdown) {
                                e.preventDefault()
                                // Focus first suggestion
                                const firstSuggestion = document.querySelector('.tag-suggestion-item')
                                if (firstSuggestion) {
                                  (firstSuggestion as HTMLElement).focus()
                                }
                              }
                            }}
                            onFocus={() => {
                              if (newTag.trim()) {
                                findSimilarTags(newTag)
                              }
                            }}
                            onBlur={() => {
                              // Delay hiding suggestions to allow clicking on them
                              setTimeout(() => {
                                setShowTagSuggestionsDropdown(false)
                              }, 200)
                            }}
                            placeholder="Add a tag..."
                            className="tag-input"
                          />
                          
                          {/* Tag Suggestions Dropdown */}
                          {showTagSuggestionsDropdown && tagSuggestions.length > 0 && (
                            <div className="tag-suggestions-dropdown">
                              <div className="tag-suggestions-header">
                                <span>Similar tags ({tagSuggestions.length}):</span>
                              </div>
                              {tagSuggestions.map((suggestion, index) => (
                                <button
                                  key={suggestion}
                                  className="tag-suggestion-item"
                                  onClick={() => selectTagSuggestion(suggestion)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault()
                                      selectTagSuggestion(suggestion)
                                    } else if (e.key === 'ArrowDown') {
                                      e.preventDefault()
                                      const nextSuggestion = document.querySelector(`.tag-suggestion-item:nth-child(${index + 2})`) as HTMLElement
                                      if (nextSuggestion) nextSuggestion.focus()
                                    } else if (e.key === 'ArrowUp') {
                                      e.preventDefault()
                                      if (index === 0) {
                                        (document.querySelector('.tag-input') as HTMLElement)?.focus()
                                      } else {
                                        const prevSuggestion = document.querySelector(`.tag-suggestion-item:nth-child(${index})`) as HTMLElement
                                        if (prevSuggestion) prevSuggestion.focus()
                                      }
                                    } else if (e.key === 'Escape') {
                                      setShowTagSuggestionsDropdown(false)
                                    }
                                  }}
                                  tabIndex={0}
                                >
                                  <span className="suggestion-tag">{suggestion}</span>
                                  <span className="suggestion-action">Click to use</span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                        <button 
                          onClick={addTag}
                          disabled={!newTag.trim()}
                          className="add-tag-btn"
                        >
                          Add
                        </button>
                      </div>
                      
                      <div className="existing-tags-edit">
                        {selectedNote.tags.map(tag => (
                          <div key={tag} className="tag-edit-item">
                            <span className="tag-edit-text">{tag}</span>
                            <button 
                              onClick={() => removeTag(tag)}
                              className="remove-tag-btn"
                              title="Remove tag"
                            >
                              ×
                            </button>
                          </div>
                        ))}
                      </div>
                      
                      <div className="tag-edit-actions">
                        <button 
                          onClick={cancelEditingTags}
                          className="cancel-tags-btn"
                        >
                          Done
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="sidebar-tags-list">
                      {selectedNote.tags.length > 0 ? (
                        selectedNote.tags.map(tag => (
                          <span key={tag} className="sidebar-tag">
                            {tag}
                          </span>
                        ))
                      ) : (
                        <span className="no-tags-text">No tags yet</span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <span className="modal-date">{selectedNote.date}</span>
              <button 
                onClick={() => deleteNote(selectedNote.id)}
                className="delete-button"
              >
                Delete Chat
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default App
