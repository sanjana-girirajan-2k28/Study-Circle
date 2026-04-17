/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  signInWithPopup, 
  GoogleAuthProvider, 
  onAuthStateChanged, 
  signOut,
  User as FirebaseUser
} from 'firebase/auth';
import { 
  collection, 
  doc, 
  setDoc, 
  getDoc, 
  addDoc, 
  updateDoc, 
  query, 
  where, 
  onSnapshot, 
  orderBy, 
  Timestamp,
  serverTimestamp,
  increment,
  runTransaction,
  deleteDoc
} from 'firebase/firestore';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Brain,
  GraduationCap,
  Target,
  Trophy,
  Plus, 
  LogOut, 
  Search, 
  Users, 
  FileText, 
  MessageCircle, 
  Send, 
  CheckCircle2, 
  Bell, 
  ChevronRight, 
  ThumbsUp, 
  ThumbsDown,
  BookOpen,
  Compass,
  X,
  Home,
  Link as LinkIcon,
  Volume2,
  VolumeX,
  Music,
  Clock,
  Layout,
  Trash2,
  Edit,
  User as UserIcon,
  Bookmark,
  Zap
} from 'lucide-react';
import { Toaster, toast } from 'react-hot-toast';
import { auth, db, OperationType, handleFirestoreError } from './firebase';
import { Board, Note, Answer, UserProfile, NoteType, DoubtCategory, StudyCompletionTrigger } from './types';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// --- Components ---

const Button = ({ 
  children, 
  className, 
  variant = 'primary', 
  ...props 
}: { 
  children: React.ReactNode; 
  className?: string; 
  variant?: 'primary' | 'secondary' | 'ghost' | 'accent-cyan' | 'accent-pink' | 'accent-yellow';
} & React.ButtonHTMLAttributes<HTMLButtonElement>) => {
  const variants = {
    primary: 'bg-accent-cyan text-black hover:opacity-90',
    secondary: 'bg-border text-text-primary hover:bg-border/80',
    ghost: 'bg-transparent text-text-dim hover:text-text-primary hover:bg-white/5',
    'accent-cyan': 'bg-accent-cyan text-black hover:opacity-90',
    'accent-pink': 'bg-accent-pink text-black hover:opacity-90',
    'accent-yellow': 'bg-accent-yellow text-black hover:opacity-90',
  };

  return (
    <button 
      className={cn(
        'px-6 py-2 rounded-full font-semibold transition-all active:scale-95 disabled:opacity-50 text-[13px]',
        variants[variant],
        className
      )} 
      {...props}
    >
      {children}
    </button>
  );
};

// --- App Context / Main Logic ---

export default function App() {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [currentBoard, setCurrentBoard] = useState<Board | null>(null);
  const [boards, setBoards] = useState<Board[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [globalSearchQuery, setGlobalSearchQuery] = useState('');
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [showCreateBoard, setShowCreateBoard] = useState(false);
  const [showEditBoard, setShowEditBoard] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [confirmModal, setConfirmModal] = useState<{
    show: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
  }>({ show: false, title: '', message: '', onConfirm: () => {} });
  
  // Real-time Theme State
  const [isButterflyActive, setIsButterflyActive] = useState(false);
  const [isRippleActive, setIsRippleActive] = useState(false);
  const [notificationNote, setNotificationNote] = useState<Note | null>(null);
  const [notificationStudy, setNotificationStudy] = useState<StudyCompletionTrigger | null>(null);
  const lastTriggerTime = useRef<number>(0);
  const lastStudyTriggerTime = useRef<number>(0);

  // Background Music Logic
  const bgAudioRef = useRef<HTMLAudioElement | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTrack, setCurrentTrack] = useState<'ambient' | 'success'>('ambient');

  const tracks = {
    ambient: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-8.mp3', // Chill Ambient
    success: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3' // Success Vibe
  };

  const playMusic = (type: 'ambient' | 'success') => {
    if (!bgAudioRef.current) {
      bgAudioRef.current = new Audio(tracks[type]);
      bgAudioRef.current.volume = 0.2;
    } else {
      bgAudioRef.current.src = tracks[type];
    }
    
    bgAudioRef.current.loop = true;
    
    if (!isMuted) {
      bgAudioRef.current.play().catch(() => {
        console.log("Autoplay blocked by browser. Interaction required.");
      });
    }
    setCurrentTrack(type);
  };

  const stopMusic = () => {
    if (bgAudioRef.current) {
      bgAudioRef.current.pause();
      bgAudioRef.current = null;
    }
  };

  const toggleMute = () => {
    if (bgAudioRef.current) {
      if (isMuted) {
        bgAudioRef.current.play().catch(() => {});
      } else {
        bgAudioRef.current.pause();
      }
    }
    setIsMuted(!isMuted);
  };

  useEffect(() => {
    if (currentBoard && !bgAudioRef.current) {
      playMusic('ambient');
    } else if (!currentBoard) {
      stopMusic();
    }
  }, [currentBoard]);

  useEffect(() => {
    if (bgAudioRef.current) {
      bgAudioRef.current.muted = isMuted;
    }
  }, [isMuted]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        const docRef = doc(db, 'users', u.uid);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          setProfile(docSnap.data() as UserProfile);
        } else {
          const newProfile = {
            uid: u.uid,
            displayName: u.displayName || 'Anonymous',
            photoURL: u.photoURL || '',
            email: u.email || '',
            notificationSound: 'default',
            notificationTiming: 1000,
          };
          await setDoc(docRef, newProfile);
          setProfile(newProfile as UserProfile);
        }
      }
      setIsAuthLoading(false);
    });
    return unsub;
  }, []);

  // Listen to board list
  useEffect(() => {
    if (!user) return;
    const q = query(collection(db, 'boards'), orderBy('createdAt', 'desc'));
    const unsub = onSnapshot(q, (snap) => {
      setBoards(snap.docs.map(d => ({ id: d.id, ...d.data() } as Board)));
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'boards'));
    return unsub;
  }, [user]);

   // Listen to current board's notes and theme triggers
  useEffect(() => {
    if (!currentBoard) {
      setNotes([]);
      return;
    }
    
    // Notes listener
    const notesQuery = query(
      collection(db, `boards/${currentBoard.id}/notes`),
      orderBy('createdAt', 'desc')
    );
    const unsubNotes = onSnapshot(notesQuery, (snap) => {
      setNotes(snap.docs.map(d => ({ id: d.id, ...d.data() } as Note)));
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'notes'));

    // Theme trigger listener
    const boardRef = doc(db, 'boards', currentBoard.id);
    const unsubBoard = onSnapshot(boardRef, (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as Board;
      
      if (data?.themeTrigger) {
        const trigger = data.themeTrigger;
        const triggerMillis = trigger.triggerTime?.toMillis() || 0;
        
        // Only trigger if it's new
        if (triggerMillis > lastTriggerTime.current) {
          lastTriggerTime.current = triggerMillis;
          activateButterflyEffect(trigger.lastAnsweredNoteId);
        }
      }

      if (data?.lastStudyCompletion) {
        const completion = data.lastStudyCompletion;
        const triggerMillis = completion.triggerTime?.toMillis() || 0;
        if (triggerMillis > lastStudyTriggerTime.current) {
          lastStudyTriggerTime.current = triggerMillis;
          activateStudyRippleEffect(completion);
        }
      }
    });

    return () => {
      unsubNotes();
      unsubBoard();
    };
  }, [currentBoard?.id]);

  const activateButterflyEffect = async (noteId: string) => {
    // Find the note that triggered this
    const noteRef = doc(db, `/boards/${currentBoard?.id}/notes`, noteId);
    const noteSnap = await getDoc(noteRef);
    if (!noteSnap.exists()) return;
    const noteData = { id: noteId, ...noteSnap.data() } as Note;

    setIsButterflyActive(true);
    setNotificationNote(noteData);
    playMusic('success');
    
    // Play custom sound if set
    if (profile?.notificationSound !== 'none') {
      const audio = new Audio('/notification.mp3'); // Mocking sound
      audio.play().catch(() => {});
    }

    setTimeout(() => {
      setIsButterflyActive(false);
      playMusic('ambient');
    }, 10000); // 10 seconds of butterfly effect

    setTimeout(() => {
      setNotificationNote(null);
    }, 8000);
  };

  const activateStudyRippleEffect = (completion: StudyCompletionTrigger) => {
    setIsRippleActive(true);
    setNotificationStudy(completion);
    playMusic('success');
    
    // Play custom sound if set
    if (profile?.notificationSound !== 'none') {
      const audio = new Audio('/notification.mp3'); // Mocking sound
      audio.play().catch(() => {});
    }

    setTimeout(() => {
       setIsRippleActive(false);
       playMusic('ambient');
    }, 4000);

    setTimeout(() => {
      setNotificationStudy(null);
    }, 6000);
  };

  const login = async () => {
    try {
      await signInWithPopup(auth, new GoogleAuthProvider());
    } catch (err) {
      toast.error('Login failed');
    }
  };

  const createBoard = async (name: string, course: string, subject: string) => {
    if (!user) return;
    try {
      const newBoard = {
        name,
        course,
        subject,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        members: [user.uid],
      };
      const docRef = await addDoc(collection(db, 'boards'), newBoard);
      setCurrentBoard({ id: docRef.id, ...newBoard } as Board);
      setShowCreateBoard(false);
      toast.success('Board created!');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'boards');
    }
  };

  const updateBoard = async (name: string, course: string, subject: string) => {
    if (!currentBoard || !user || currentBoard.createdBy !== user!.uid) return;
    try {
      await updateDoc(doc(db, 'boards', currentBoard.id), { name, course, subject });
      setCurrentBoard({ ...currentBoard, name, course, subject });
      setShowEditBoard(false);
      toast.success('Board settings updated!');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'boards');
    }
  };

  const deleteBoard = async (boardIdParam?: string) => {
    if (!user) return;
    
    // If boardIdParam is provided, use it (from sidebar), otherwise use currentBoard
    const boardToDelete = boardIdParam ? boards.find(b => b.id === boardIdParam) : currentBoard;
    
    if (!boardToDelete) return;
    
    const boardId = boardToDelete.id;
    const isCreator = boardToDelete.createdBy === user.uid;

    if (!isCreator) {
      toast.error('Only the board creator can delete this board');
      return;
    }
    
    setConfirmModal({
      show: true,
      title: 'Delete Board',
      message: `Delete board "${boardToDelete.name}"? This will permanently remove all notes and data within it.`,
      onConfirm: async () => {
        try {
          setConfirmModal(prev => ({ ...prev, show: false }));
          if (currentBoard?.id === boardId) {
            setCurrentBoard(null);
            setShowEditBoard(false);
          }
          await deleteDoc(doc(db, 'boards', boardId));
          toast.success('Board deleted successfully');
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `boards/${boardId}`);
        }
      }
    });
  };

  const updateNoteContent = async (noteId: string, content: string) => {
    if (!currentBoard) return;
    try {
      await updateDoc(doc(db, `boards/${currentBoard.id}/notes`, noteId), { content });
      toast.success('Note updated');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'notes');
    }
  };

  const toggleBoardLike = async (boardId: string) => {
    if (!user) return;
    const boardRef = doc(db, 'boards', boardId);
    try {
      await runTransaction(db, async (transaction) => {
        const snap = await transaction.get(boardRef);
        if (!snap.exists()) return;
        const data = snap.data() as Board;
        const likedBy = data.likedBy || {};
        const isLiked = !!likedBy[user.uid];
        const newLikes = (data.likes || 0) + (isLiked ? -1 : 1);
        const newLikedBy = { ...likedBy };
        
        if (isLiked) delete newLikedBy[user.uid];
        else newLikedBy[user.uid] = true;
        
        transaction.update(boardRef, { likes: newLikes, likedBy: newLikedBy });
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'boards');
    }
  };

  const toggleNoteLike = async (noteId: string) => {
    if (!user || !currentBoard) return;
    const noteRef = doc(db, `boards/${currentBoard.id}/notes`, noteId);
    try {
      await runTransaction(db, async (transaction) => {
        const snap = await transaction.get(noteRef);
        if (!snap.exists()) return;
        const data = snap.data() as Note;
        const likedBy = data.likedBy || {};
        const isLiked = !!likedBy[user.uid];
        const newLikes = (data.likes || 0) + (isLiked ? -1 : 1);
        const newLikedBy = { ...likedBy };
        
        if (isLiked) delete newLikedBy[user.uid];
        else newLikedBy[user.uid] = true;
        
        transaction.update(noteRef, { likes: newLikes, likedBy: newLikedBy });
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'notes');
    }
  };

  const deleteNote = async (noteId: string) => {
    if (!currentBoard) return;
    
    setConfirmModal({
      show: true,
      title: 'Delete Note',
      message: 'Delete this note permanently?',
      onConfirm: async () => {
        try {
          await deleteDoc(doc(db, `boards/${currentBoard.id}/notes`, noteId));
          setConfirmModal(prev => ({ ...prev, show: false }));
          toast.success('Note removed');
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, 'notes');
        }
      }
    });
  };

  const completeStudySession = async (topic: string, durationMs: number) => {
    if (!currentBoard || !user) return;
    try {
      await updateDoc(doc(db, 'boards', currentBoard.id), {
        lastStudyCompletion: {
          userId: user.uid,
          userName: user.displayName || 'Anonymous',
          topic,
          durationMs,
          triggerTime: serverTimestamp()
        }
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'boards');
    }
  };

  const joinBoardByLink = async (link: string) => {
    try {
      // Better board ID extraction: handle URLs or just plain IDs
      let boardId = link.trim();
      if (boardId.includes('/')) {
        const parts = boardId.split('/');
        boardId = parts[parts.length - 1] || parts[parts.length - 2];
      }
      boardId = boardId.split('?')[0]; // strip query params
      
      if (!boardId) {
        toast.error('Invalid link');
        return;
      }

      const boardRef = doc(db, 'boards', boardId);
      const snap = await getDoc(boardRef);
      if (snap.exists()) {
        const data = snap.data() as Board;
        if (!data.members.includes(user!.uid)) {
          await updateDoc(boardRef, {
            members: [...data.members, user!.uid]
          });
          toast.success('Joined board!');
        }
        setCurrentBoard({ id: boardId, ...data } as Board);
      } else {
        toast.error('Board not found');
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'boards');
      toast.error('Could not join board');
    }
  };

  // --- Board Invite URL Handler ---
  useEffect(() => {
    if (user && !isAuthLoading) {
      const path = window.location.pathname;
      if (path.includes('/board/')) {
        const boardId = path.split('/board/').pop()?.split('/')[0]?.split('?')[0];
        if (boardId) {
          joinBoardByLink(boardId);
          window.history.replaceState({}, '', '/');
        }
      }
    }
  }, [user, isAuthLoading, joinBoardByLink]);

  if (isAuthLoading) return <div className="h-screen flex items-center justify-center font-display text-2xl animate-pulse">STUDY CIRCLE...</div>;

  return (
    <div className="min-h-screen bg-bg text-text-primary font-sans overflow-hidden">
      {/* Dynamic Background Elements */}
      <div className="fixed inset-0 pointer-events-none z-0">
        <div className="orb orb-cyan" />
        <div className="orb orb-pink" />
        <div className={cn(
          "absolute inset-0 transition-all duration-[1.5s] butterfly-effect-bg",
          isButterflyActive && "butterfly-effect-active"
        )} />
        
        {isRippleActive && (
          <div className="absolute inset-0 flex items-center justify-center">
            {[1, 2, 3].map(i => (
              <motion.div
                key={i}
                initial={{ scale: 0, opacity: 0.5 }}
                animate={{ scale: 5, opacity: 0 }}
                transition={{ duration: 4, repeat: Infinity, delay: i * 1 }}
                className="absolute w-[30vh] h-[30vh] border-2 border-accent-cyan rounded-full"
              />
            ))}
          </div>
        )}

        {/* Floating Icons Decor */}
        {[BookOpen, Brain, Zap, Trophy, GraduationCap, Target].map((Icon, i) => (
          <motion.div
            key={i}
            initial={{ 
              x: `${Math.random() * 100}%`, 
              y: `${Math.random() * 100}%`, 
              opacity: 0 
            }}
            animate={{ 
              x: [`${Math.random() * 100}%`, `${Math.random() * 100}%`, `${Math.random() * 100}%`],
              y: [`${Math.random() * 100}%`, `${Math.random() * 100}%`, `${Math.random() * 100}%`],
              rotate: [0, 180, 360],
              opacity: [0, 0.15, 0]
            }}
            transition={{ 
              duration: 15 + Math.random() * 10, 
              repeat: Infinity, 
              ease: "linear" 
            }}
            className="absolute pointer-events-none"
          >
            <Icon className="w-8 h-8 text-accent-cyan/10" />
          </motion.div>
        ))}
      </div>
      
      <Toaster position="bottom-right" />
      
      {!user ? (
        <LandingPage onLogin={login} />
      ) : (
        <div className="relative z-10 flex min-h-screen">
          {/* Sidebar / Board List */}
          <aside className="fixed top-0 left-0 w-[240px] h-full border-r border-border bg-sidebar-bg z-40 flex flex-col">
            <div className="p-[30px] font-extrabold text-[18px] tracking-widest text-accent-cyan flex items-center justify-between group">
              <button 
                onClick={() => setCurrentBoard(null)}
                className="flex items-center gap-2.5 hover:opacity-80 transition-opacity"
              >
                <span className="text-xl">◈</span>
                <span>STUDY CIRCLE</span>
              </button>
              <button 
                onClick={() => setCurrentBoard(null)}
                className="p-1.5 hover:bg-white/5 rounded-lg text-text-dim hover:text-accent-cyan transition-all"
                title="Explore All Circles"
              >
                <Compass className="w-5 h-5" />
              </button>
            </div>

              <div className="flex-1 overflow-y-auto px-2.5 space-y-6">
                <div>
                  <div className="px-2 mb-6">
                    <button
                      onClick={() => setCurrentBoard(null)}
                      className={cn(
                        "w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold transition-all group",
                        !currentBoard ? "bg-accent-cyan/10 text-accent-cyan border border-accent-cyan/20" : "text-text-dim hover:bg-white/5 hover:text-text-primary"
                      )}
                    >
                      <Home className={cn("w-4 h-4 transition-colors", !currentBoard ? "text-accent-cyan" : "group-hover:text-accent-cyan")} />
                      <span className="uppercase tracking-[2px] text-[11px]">Dashboard</span>
                    </button>
                  </div>

                  <div className="flex items-center justify-between px-3.5 mb-4 font-sans">
                    <h2 className="text-[10px] font-semibold uppercase tracking-[2px] text-text-dim/60">My Circles</h2>
                    <button 
                      onClick={() => setShowCreateBoard(true)}
                      className="p-1 hover:bg-white/5 rounded-lg text-accent-cyan"
                    >
                      <Plus className="w-5 h-5" />
                    </button>
                  </div>
                  <div className="space-y-6">
                    {(Object.entries(
                      boards
                        .filter(b => b.members.includes(user.uid))
                        .sort((a, b) => (b.likes || 0) - (a.likes || 0))
                        .reduce((acc, b) => {
                          if (!acc[b.course]) acc[b.course] = [];
                          acc[b.course].push(b);
                          return acc;
                        }, {} as Record<string, Board[]>)
                    ) as [string, Board[]][]).map(([course, courseBoards]) => (
                      <div key={course} className="space-y-1">
                        <h3 className="px-4 text-[9px] uppercase tracking-widest text-text-dim/40 font-bold mb-2">{course}</h3>
                        {courseBoards.map(board => (
                          <div key={board.id} className="relative group/item px-1">
                            <button
                              onClick={() => setCurrentBoard(board)}
                              className={cn(
                                "w-full text-left px-4 py-2.5 rounded-xl text-sm transition-all flex flex-col group relative",
                                currentBoard?.id === board.id ? "bg-white/5 text-text-primary border border-white/10" : "text-text-dim hover:bg-white/5 border border-transparent"
                              )}
                            >
                              <div className="flex items-center justify-between w-full pr-6">
                                <span className="truncate font-bold tracking-tight text-[13px]"># {board.name}</span>
                                <div className="flex items-center gap-1 text-[10px] opacity-40 group-hover:opacity-100 transition-opacity">
                                  <ThumbsUp className={cn("w-3 h-3", board.likedBy?.[user.uid] && "text-accent-cyan opacity-100")} />
                                  <span>{board.likes || 0}</span>
                                </div>
                              </div>
                              <span className="truncate text-[9px] opacity-40 uppercase tracking-widest mt-0.5">{board.subject}</span>
                            </button>
                            
                            <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1 opacity-0 group-hover/item:opacity-100 transition-all">
                              <button 
                                onClick={(e) => { e.stopPropagation(); toggleBoardLike(board.id); }}
                                className={cn("p-1.5 rounded-lg transition-colors", board.likedBy?.[user.uid] ? "text-accent-cyan bg-accent-cyan/10" : "text-text-dim hover:bg-white/10")}
                              >
                                <ThumbsUp className="w-3.5 h-3.5" />
                              </button>
                              {board.createdBy === user.uid && (
                                <button 
                                  onClick={(e) => { e.stopPropagation(); deleteBoard(board.id); }}
                                  className="p-1.5 hover:bg-red-500/10 text-red-500 rounded-lg"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    ))}

                    {boards.filter(b => b.members.includes(user.uid)).length === 0 && (
                       <div className="px-4 py-2 text-[10px] text-text-dim italic">No circles yet.</div>
                    )}
                  </div>
                </div>

              <div className="pt-4 mt-4 border-t border-border/10 px-2">
                <button onClick={() => setShowSettings(true)} className="w-full text-left px-4 py-3 rounded-xl text-sm text-text-dim hover:bg-white/5 transition-all flex items-center gap-3 group">
                  <Bell className="w-4 h-4 group-hover:text-accent-cyan transition-colors" />
                  <span>Notification Settings</span>
                </button>
              </div>
            </div>

            <div className="p-5 border-t border-border mt-auto">
              <div className="flex items-center gap-3.5">
                <div className="w-8 h-8 rounded-full bg-border border border-border overflow-hidden">
                  <img src={user.photoURL || ''} alt="" className="w-full h-full object-cover" />
                </div>
                <div>
                  <div className="text-[13px] font-semibold">{user.displayName}</div>
                  <button 
                    onClick={() => signOut(auth)}
                    className="text-[10px] text-text-dim uppercase tracking-tighter hover:text-text-primary"
                  >
                    Sign Out
                  </button>
                </div>
              </div>
            </div>
          </aside>

          {/* Main Content */}
          <main className="pl-[240px] flex-1 flex flex-col min-h-screen main-gradient relative overflow-hidden">
            <header className="h-[70px] glass-header px-[30px] flex items-center justify-between z-10">
              <div className="relative w-[400px]">
                 <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-text-dim" />
                 <input 
                    type="text" 
                    placeholder="discover circle, notes, users..."
                    value={globalSearchQuery}
                    onChange={(e) => setGlobalSearchQuery(e.target.value)}
                    className="w-full bg-card-bg border border-border rounded-full py-1.5 pl-10 pr-4 text-[13px] text-text-primary focus:outline-none focus:border-accent-cyan/30 transition-all font-medium"
                 />
                 {globalSearchQuery && (
                   <button 
                     onClick={() => setGlobalSearchQuery('')}
                     className="absolute right-4 top-1/2 -translate-y-1/2 text-text-dim hover:text-text-primary p-1 bg-white/5 rounded-full"
                   >
                     <X className="w-3 h-3" />
                   </button>
                 )}
              </div>
              <div className="flex items-center gap-5">
                <button 
                  onClick={() => setShowCreateBoard(true)} 
                  className="bg-accent-cyan text-black px-4 py-2 rounded-full font-semibold text-[12px] hover:opacity-90"
                >
                  + Create Board
                </button>
                <button onClick={() => setShowSettings(true)} className="text-text-dim text-[18px] hover:text-text-primary transition-colors">
                  ⚙
                </button>
                <button 
                  onClick={toggleMute} 
                  className="text-text-dim hover:text-text-primary transition-all p-1.5 rounded-xl hover:bg-white/5"
                  title={isMuted ? "Unmute Ambient" : "Mute Ambient"}
                >
                  {isMuted ? <VolumeX className="w-5 h-5" /> : <Music className="w-5 h-5 text-accent-cyan" />}
                </button>
              </div>
            </header>

            <div className="flex-1 overflow-y-auto z-10">
              <AnimatePresence mode="wait">
                {globalSearchQuery ? (
                  <motion.div
                    key="search-results"
                    initial={{ opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.98 }}
                    className="p-[30px] max-w-6xl mx-auto"
                  >
                     <h2 className="text-2xl font-black mb-8 italic uppercase tracking-tight">
                       Discovering: <span className="text-accent-cyan">"{globalSearchQuery}"</span>
                     </h2>

                     <div className="space-y-12">
                       {/* Board Results */}
                       <section>
                         <h3 className="text-[10px] uppercase tracking-[3px] font-bold text-text-dim mb-4 flex items-center gap-2">
                           <Layout className="w-3 h-3" /> Circles FOUND
                         </h3>
                         <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                           {boards.filter(b => 
                             b.name.toLowerCase().includes(globalSearchQuery.toLowerCase()) ||
                             b.subject.toLowerCase().includes(globalSearchQuery.toLowerCase()) ||
                             b.course.toLowerCase().includes(globalSearchQuery.toLowerCase())
                           ).map(board => (
                             <motion.div 
                               key={board.id}
                               whileHover={{ x: 5 }}
                               onClick={() => {
                                 if (board.members.includes(user.uid)) setCurrentBoard(board);
                                 else joinBoardByLink(board.id);
                                 setGlobalSearchQuery('');
                               }}
                               className="bg-card-bg border border-border p-5 rounded-2xl flex items-center justify-between group cursor-pointer hover:border-accent-cyan/40"
                             >
                               <div>
                                 <h4 className="font-bold text-accent-cyan">{board.name}</h4>
                                 <p className="text-[10px] text-text-dim uppercase tracking-widest">{board.subject} • {board.course}</p>
                               </div>
                               <div className="flex items-center gap-2 text-xs text-text-dim">
                                 <Users className="w-3 h-3" /> {board.members.length}
                               </div>
                             </motion.div>
                           ))}
                         </div>
                       </section>

                       {/* Note Results */}
                       {currentBoard && (
                         <section>
                           <h3 className="text-[10px] uppercase tracking-[3px] font-bold text-text-dim mb-4 flex items-center gap-2">
                             <Bookmark className="w-3 h-3" /> Notes in {currentBoard.name}
                           </h3>
                           <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                             {notes.filter(n => 
                               n.content.toLowerCase().includes(globalSearchQuery.toLowerCase()) ||
                               n.authorName.toLowerCase().includes(globalSearchQuery.toLowerCase())
                             ).map(note => (
                               <div key={note.id} className="bg-card-bg border border-border p-5 rounded-2xl opacity-80 decoration-accent-cyan/20 group hover:opacity-100 transition-opacity">
                                 <p className="text-sm italic line-clamp-2">"{note.content}"</p>
                                 <div className="mt-3 flex items-center justify-between">
                                   <div className="text-[10px] text-text-dim uppercase tracking-widest">— {note.authorName}</div>
                                   <div className="text-[9px] px-2 py-0.5 bg-white/5 rounded-full text-accent-cyan uppercase font-bold tracking-tighter">{note.type}</div>
                                 </div>
                               </div>
                             ))}
                             {notes.filter(n => n.content.toLowerCase().includes(globalSearchQuery.toLowerCase())).length === 0 && (
                               <div className="col-span-full text-center py-4 bg-white/5 rounded-xl border border-dashed border-border text-[10px] uppercase tracking-widest text-text-dim">No matching notes in this circle</div>
                             )}
                           </div>
                         </section>
                       )}

                       {/* User Results - Derived from notes/boards */}
                       <section>
                         <h3 className="text-[10px] uppercase tracking-[3px] font-bold text-text-dim mb-4 flex items-center gap-2">
                           <UserIcon className="w-3 h-3" /> Nexus Pioneers
                         </h3>
                         <div className="flex flex-wrap gap-3">
                           {Array.from(new Set(notes.map(n => n.authorName))).filter(name => 
                             (name as string).toLowerCase().includes(globalSearchQuery.toLowerCase())
                           ).map(name => {
                             const n = name as string;
                             return (
                               <div key={n} className="px-4 py-2 bg-card-bg border border-border rounded-full flex items-center gap-2 group hover:border-accent-cyan/40 transition-all cursor-default">
                                 <div className="w-5 h-5 rounded-full bg-accent-cyan/20 flex items-center justify-center text-[10px] font-bold text-accent-cyan uppercase">
                                   {n.charAt(0)}
                                 </div>
                                 <span className="text-sm font-bold tracking-tight">{n}</span>
                                 <Zap className="w-3 h-3 text-accent-cyan opacity-0 group-hover:opacity-100 transition-opacity" />
                               </div>
                             );
                           })}
                           {Array.from(new Set(notes.map(n => n.authorName))).filter(name => 
                             (name as string).toLowerCase().includes(globalSearchQuery.toLowerCase())
                           ).length === 0 && (
                             <div className="text-[10px] text-text-dim uppercase tracking-widest italic opacity-50">Searching pioneers in this nexus...</div>
                           )}
                         </div>
                       </section>
                     </div>
                  </motion.div>
                ) : currentBoard ? (
                  <motion.div
                    key={currentBoard.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="p-[30px]"
                  >
                    <BoardView 
                      board={currentBoard} 
                      notes={notes} 
                      user={user as any} 
                      profile={profile}
                      isButterflyActive={isButterflyActive}
                      onEditSettings={() => setShowEditBoard(true)}
                      onUpdateNote={updateNoteContent}
                      onDeleteNote={deleteNote}
                      onToggleNoteLike={toggleNoteLike}
                      onCompleteStudy={completeStudySession}
                    />
                  </motion.div>
                ) : (
                  <div className="max-w-6xl mx-auto py-20 px-6">
                    <motion.div 
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="mb-16 text-center"
                    >
                      <h1 className="text-4xl font-black mb-4 tracking-tighter uppercase italic">
                         Find your <span className="text-accent-cyan">Synergy</span>
                      </h1>
                      <p className="text-text-dim max-w-lg mx-auto leading-relaxed">
                        Explore the most active study circles or build your own knowledge nexus. 
                        Join communities, clear doubts, and grow together.
                      </p>
                    </motion.div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                       <motion.div 
                         whileHover={{ scale: 1.02 }}
                         onClick={() => setShowCreateBoard(true)}
                         className="h-full border-2 border-dashed border-border rounded-3xl p-8 flex flex-col items-center justify-center text-center cursor-pointer hover:border-accent-cyan/50 hover:bg-accent-cyan/5 transition-all group"
                       >
                         <div className="w-16 h-16 rounded-2xl bg-white/5 flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                            <Plus className="w-8 h-8 text-accent-cyan" />
                         </div>
                         <h3 className="text-xl font-bold mb-2">Create New Circle</h3>
                         <p className="text-[11px] uppercase tracking-widest text-text-dim">Start a new community</p>
                       </motion.div>

                       {boards
                        .filter(b => !b.members.includes(user.uid))
                        .sort((a, b) => (b.likes || 0) - (a.likes || 0))
                        .slice(0, 5)
                        .map((board, idx) => (
                          <motion.div 
                             key={board.id}
                             initial={{ opacity: 0, y: 20 }}
                             animate={{ opacity: 1, y: 0 }}
                             transition={{ delay: idx * 0.1 }}
                             className="bg-card-bg border border-border p-8 rounded-3xl relative overflow-hidden group hover:border-accent-cyan/40 transition-all"
                          >
                             <div className="absolute top-0 right-0 p-6 opacity-5 group-hover:opacity-10 transition-opacity">
                               <span className="text-6xl font-black italic">0{idx + 1}</span>
                             </div>

                             <div className="relative z-10 h-full flex flex-col">
                               <div className="flex items-center justify-between mb-2">
                                 <span className="text-[10px] font-bold uppercase tracking-[2px] text-accent-cyan">{board.course}</span>
                                 <div className="flex items-center gap-1.5 text-xs font-bold text-text-dim group-hover:text-text-primary transition-colors">
                                   <ThumbsUp className="w-3.5 h-3.5 fill-accent-cyan/0 group-hover:fill-accent-cyan/20" />
                                   {board.likes || 0}
                                 </div>
                               </div>
                               
                               <h3 className="text-2xl font-black mb-1 truncate tracking-tight uppercase italic">{board.name}</h3>
                               <p className="text-sm text-text-dim mb-8 underline decoration-accent-cyan/20 underline-offset-4">{board.subject}</p>
                               
                               <div className="mt-auto flex gap-3">
                                 <Button 
                                   onClick={() => joinBoardByLink(board.id)} 
                                   variant="accent-cyan" 
                                   className="flex-1 py-4 text-[11px] font-bold uppercase tracking-[2px]"
                                 >
                                   Join Circle
                                 </Button>
                                 <button 
                                   onClick={(e) => { e.stopPropagation(); toggleBoardLike(board.id); }}
                                   className={cn(
                                     "p-4 rounded-xl border border-border transition-all hover:border-accent-cyan/30",
                                      board.likedBy?.[user.uid] ? "bg-accent-cyan/10 border-accent-cyan/40 text-accent-cyan" : "bg-bg text-text-dim"
                                   )}
                                 >
                                   <ThumbsUp className="w-5 h-5" />
                                 </button>
                               </div>
                             </div>
                          </motion.div>
                        ))}
                    </div>

                    <div className="mt-20 border-t border-border pt-10 grid grid-cols-1 md:grid-cols-2 gap-20">
                       <div className="flex items-center gap-10">
                         <div className="text-left">
                            <div className="text-[32px] font-black tracking-tighter italic">{boards.length}</div>
                            <div className="text-[10px] uppercase tracking-widest text-text-dim">Total Circles</div>
                         </div>
                         <div className="w-px h-12 bg-border" />
                         <div className="text-left">
                            <div className="text-[32px] font-black tracking-tighter italic text-accent-cyan">{boards.reduce((acc, b) => acc + (b.likes || 0), 0)}</div>
                            <div className="text-[10px] uppercase tracking-widest text-text-dim">Collective Vibes</div>
                         </div>
                       </div>
                       
                       <div className="space-y-4">
                          <h4 className="text-[10px] uppercase tracking-[2px] font-bold text-text-dim">New & Noteworthy</h4>
                          <div className="space-y-2">
                             {boards
                               .filter(b => !b.members.includes(user.uid))
                               .sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0))
                               .slice(0, 2)
                               .map(b => (
                                 <div key={b.id} className="flex items-center justify-between p-4 bg-white/5 rounded-2xl border border-white/5 group hover:border-white/10 transition-all">
                                    <div className="flex flex-col">
                                       <span className="text-sm font-bold">{b.name}</span>
                                       <span className="text-[10px] text-text-dim uppercase tracking-widest">{b.course}</span>
                                    </div>
                                    <Button variant="ghost" onClick={() => joinBoardByLink(b.id)} className="text-[10px] uppercase tracking-widest py-1.5 px-3">Join</Button>
                                 </div>
                               ))}
                          </div>
                       </div>
                    </div>
                  </div>
                )}
              </AnimatePresence>
            </div>
          </main>
        </div>
      )}

      {/* Modals & Overlays */}
      {showCreateBoard && (
        <div className="fixed inset-0 bg-bg/80 backdrop-blur-md z-50 flex items-center justify-center p-6">
          <motion.div 
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="w-full max-w-md bg-card-bg border border-border rounded-2xl p-8 shadow-neon"
          >
            <div className="flex items-center justify-between mb-8">
              <h2 className="text-2xl font-bold">New Board</h2>
              <button onClick={() => setShowCreateBoard(false)} className="text-text-dim hover:text-text-primary"><X /></button>
            </div>
            <form onSubmit={(e) => {
              e.preventDefault();
              const target = e.target as any;
              createBoard(target.boardName.value, target.course.value, target.subject.value);
            }} className="space-y-6">
              <div>
                <label className="block text-[10px] uppercase tracking-[2px] text-text-dim mb-3">Board Name</label>
                <input 
                  name="boardName" 
                  required 
                  placeholder="e.g. DSA Grind"
                  className="w-full bg-bg border border-border rounded-xl py-4 px-6 focus:outline-none focus:border-accent-cyan/50 text-sm"
                />
              </div>
              <div>
                <label className="block text-[10px] uppercase tracking-[2px] text-text-dim mb-3">Course Name</label>
                <input 
                  name="course" 
                  required 
                  placeholder="e.g. Computer Science"
                  className="w-full bg-bg border border-border rounded-xl py-4 px-6 focus:outline-none focus:border-accent-cyan/50 text-sm"
                />
              </div>
              <div>
                <label className="block text-[10px] uppercase tracking-[2px] text-text-dim mb-3">Subject</label>
                <input 
                  name="subject" 
                  required 
                  placeholder="e.g. Data Structures"
                  className="w-full bg-bg border border-border rounded-xl py-4 px-6 focus:outline-none focus:border-accent-cyan/50 text-sm"
                />
              </div>
              <Button variant="accent-cyan" className="w-full py-4 text-sm font-bold uppercase tracking-widest">Initialize Board</Button>
            </form>
          </motion.div>
        </div>
      )}

      {showEditBoard && currentBoard && (
        <div className="fixed inset-0 bg-bg/80 backdrop-blur-md z-[51] flex items-center justify-center p-6">
          <motion.div 
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="w-full max-w-md bg-card-bg border border-border rounded-2xl p-8 shadow-neon"
          >
            <div className="flex items-center justify-between mb-8">
              <h2 className="text-2xl font-bold">Board Settings</h2>
              <button onClick={() => setShowEditBoard(false)} className="text-text-dim hover:text-text-primary"><X /></button>
            </div>
            <form onSubmit={(e) => {
              e.preventDefault();
              const target = e.target as any;
              updateBoard(target.boardName.value, target.course.value, target.subject.value);
            }} className="space-y-6">
              <div>
                <label className="block text-[10px] uppercase tracking-[2px] text-text-dim mb-3">Board Name</label>
                <input 
                  name="boardName" 
                  required 
                  defaultValue={currentBoard.name}
                  className="w-full bg-bg border border-border rounded-xl py-4 px-6 focus:outline-none focus:border-accent-cyan/50 text-sm"
                />
              </div>
              <div>
                <label className="block text-[10px] uppercase tracking-[2px] text-text-dim mb-3">Course Name</label>
                <input 
                  name="course" 
                  required 
                  defaultValue={currentBoard.course}
                  className="w-full bg-bg border border-border rounded-xl py-4 px-6 focus:outline-none focus:border-accent-cyan/50 text-sm"
                />
              </div>
              <div>
                <label className="block text-[10px] uppercase tracking-[2px] text-text-dim mb-3">Subject</label>
                <input 
                  name="subject" 
                  required 
                  defaultValue={currentBoard.subject}
                  className="w-full bg-bg border border-border rounded-xl py-4 px-6 focus:outline-none focus:border-accent-cyan/50 text-sm"
                />
              </div>
              <div className="flex gap-4">
                <Button type="submit" variant="accent-cyan" className="flex-1 py-4 text-sm font-bold uppercase tracking-widest">Save Changes</Button>
                <button 
                  type="button"
                  onClick={() => deleteBoard()}
                  className="px-4 bg-red-500/10 hover:bg-red-500/20 text-red-500 rounded-xl transition-all border border-red-500/20 flex items-center justify-center"
                  title="Delete Board"
                >
                  <Trash2 className="w-5 h-5" />
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {confirmModal.show && (
        <div className="fixed inset-0 bg-bg/90 backdrop-blur-xl z-[100] flex items-center justify-center p-6">
          <motion.div 
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="w-full max-w-sm bg-card-bg border border-border rounded-2xl p-8 shadow-neon relative overflow-hidden"
          >
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-red-500/0 via-red-500 to-red-500/0" />
            <h2 className="text-xl font-bold mb-4 flex items-center gap-3 font-sans">
              <span className="text-red-500">⚠</span> {confirmModal.title}
            </h2>
            <p className="text-text-dim text-sm mb-8 leading-relaxed font-sans">
              {confirmModal.message}
            </p>
            <div className="flex gap-4">
               <button 
                  onClick={() => setConfirmModal(prev => ({ ...prev, show: false }))}
                  className="flex-1 py-3 px-6 rounded-xl bg-white/5 border border-border text-text-dim font-bold uppercase tracking-widest text-[11px] hover:bg-white/10"
                >
                  Cancel
                </button>
                <Button 
                  onClick={confirmModal.onConfirm}
                  className="flex-1 py-3 px-6 rounded-xl bg-red-500 text-black hover:bg-red-600 font-bold uppercase tracking-widest text-[11px]"
                >
                  Confirm
                </Button>
            </div>
          </motion.div>
        </div>
      )}

      {/* Notification Toast */}
      <AnimatePresence>
        {notificationNote && (
          <motion.div
            initial={{ x: 100, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 100, opacity: 0 }}
            className="fixed top-10 right-10 w-80 bg-card-bg border-accent-cyan/50 border-2 rounded-2xl p-6 z-50 shadow-neon"
          >
            <div className="flex items-center gap-3 mb-3 text-accent-cyan">
              <CheckCircle2 className="w-5 h-5" />
              <span className="text-[10px] font-bold uppercase tracking-[2px]">Doubt Cleared!</span>
            </div>
            <p className="text-sm line-clamp-2 italic text-text-primary leading-relaxed">"{notificationNote.content}"</p>
            <div className="mt-4 text-[10px] text-text-dim/60 uppercase tracking-widest">{notificationNote.authorName} • Just now</div>
          </motion.div>
        )}

        {notificationStudy && (
          <motion.div
            initial={{ y: -100, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -100, opacity: 0 }}
            className="fixed top-10 left-1/2 -translate-x-1/2 w-[450px] bg-black/80 backdrop-blur-3xl border-accent-cyan/50 border-2 rounded-[40px] p-10 z-50 text-center shadow-[0_0_100px_rgba(0,245,255,0.2)]"
          >
            <div className="w-16 h-16 rounded-full bg-accent-cyan/20 flex items-center justify-center mx-auto mb-6 shadow-neon animate-bounce">
               <BookOpen className="w-8 h-8 text-accent-cyan" />
            </div>
            <h3 className="text-2xl font-black mb-2 tracking-tighter uppercase italic text-text-primary">
              {notificationStudy.userName} has Mastered {notificationStudy.topic}!
            </h3>
            <p className="text-text-dim text-base mb-6 font-medium">
              A profound focused session of <span className="text-accent-cyan font-black font-mono">{Math.floor(notificationStudy.durationMs / 60000)} mins</span> was completed.
            </p>
            <div className="flex items-center justify-center gap-2">
              <div className="h-[1px] flex-1 bg-gradient-to-r from-transparent via-accent-cyan/30 to-transparent" />
              <div className="text-[10px] uppercase tracking-[4px] text-accent-cyan font-black animate-pulse">Resonating across Nexus</div>
              <div className="h-[1px] flex-1 bg-gradient-to-r from-transparent via-accent-cyan/30 to-transparent" />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {showSettings && (
        <div className="fixed inset-0 bg-bg/80 backdrop-blur-md z-50 flex items-center justify-center p-6">
          <motion.div 
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="w-full max-w-md bg-card-bg border border-border rounded-2xl p-8 shadow-neon"
          >
            <div className="flex items-center justify-between mb-8">
              <h2 className="text-2xl font-bold">Preferences</h2>
              <button onClick={() => setShowSettings(false)} className="text-text-dim hover:text-text-primary"><X /></button>
            </div>
            
            <div className="space-y-8">
              <div>
                <label className="block text-[10px] uppercase tracking-[2px] text-text-dim mb-4 flex items-center gap-2">
                  <Volume2 className="w-4 h-4" /> Notification Sound
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {['default', 'chime', 'bell', 'none'].map(s => (
                    <button
                      key={s}
                      onClick={async () => {
                        const newProfile = { ...profile!, notificationSound: s };
                        await setDoc(doc(db, 'users', user!.uid), newProfile);
                        setProfile(newProfile);
                        toast.success(`Sound set to ${s}`);
                      }}
                      className={cn(
                        "px-4 py-2 rounded-xl text-[11px] font-bold transition-all capitalize uppercase tracking-widest",
                        profile?.notificationSound === s ? "bg-accent-cyan text-black shadow-neon" : "bg-bg text-text-dim border border-border hover:border-text-dim/50"
                      )}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[10px] uppercase tracking-[2px] text-text-dim mb-4 flex items-center gap-2">
                  <Clock className="w-4 h-4" /> Notification Timing (ms)
                </label>
                <input 
                  type="range"
                  min="0"
                  max="5000"
                  step="500"
                  value={profile?.notificationTiming || 1000}
                  onChange={async (e) => {
                    const timing = parseInt(e.target.value);
                    const newProfile = { ...profile!, notificationTiming: timing };
                    await setDoc(doc(db, 'users', user!.uid), newProfile);
                    setProfile(newProfile);
                  }}
                  className="w-full accent-accent-cyan mb-2"
                />
                <div className="text-right text-[10px] text-text-dim uppercase tracking-widest">{profile?.notificationTiming || 1000}ms delay</div>
              </div>

              <Button onClick={() => setShowSettings(false)} variant="secondary" className="w-full py-4 uppercase tracking-widest text-[11px] font-bold">
                Save & Close
              </Button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}

// --- Sub-Components ---

function LandingPage({ onLogin }: { onLogin: () => void }) {
  return (
    <div className="min-h-screen w-full flex items-center justify-center p-6 text-center relative z-10 overflow-x-hidden">
      <div className="max-w-3xl relative z-10">
        <motion.div 
          initial={{ scale: 0.8, opacity: 0, rotate: -20 }} 
          animate={{ scale: 1, opacity: 1, rotate: 0 }}
          className="w-24 h-24 rounded-3xl bg-card-bg border border-border flex items-center justify-center mx-auto mb-12 shadow-neon relative moving-ui-element"
        >
          <span className="text-4xl text-accent-cyan animate-pulse">◈</span>
          <div className="absolute -top-4 -right-4 w-8 h-8 rounded-full bg-accent-pink blur-md opacity-50 animate-bounce" />
        </motion.div>
        
        <motion.h1 
          initial={{ y: 30, opacity: 0, scale: 0.9 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          transition={{ duration: 0.8, type: "spring" }}
          className="text-8xl font-black mb-8 tracking-tighter text-text-primary leading-none"
        >
          STUDY <span className="text-accent-cyan italic">CIRCLE</span>
        </motion.h1>
        
        <motion.p 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.4 }}
          className="text-lg text-text-dim mb-16 max-w-xl mx-auto font-medium"
        >
          A high-performance workspace for elite students. 
          Real-time collaborative insights powered by the <span className="text-accent-pink">Midnight Butterfly Effect</span>.
        </motion.p>
        
        <motion.div
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.6 }}
        >
          <Button onClick={onLogin} variant="accent-cyan" className="px-16 py-6 text-xl uppercase tracking-[4px] font-bold moving-ui-element shadow-neon hover:shadow-[0_0_40px_rgba(0,245,255,0.4)] transition-all">
            Enter Nexus
          </Button>
          <div className="mt-12 flex items-center justify-center gap-12 text-[10px] text-text-dim uppercase tracking-[3px] font-bold">
             <span className="flex items-center gap-2">◈ COLLABORATIVE</span>
             <span className="flex items-center gap-2">◈ REAL-TIME</span>
             <span className="flex items-center gap-2">◈ SECURE</span>
          </div>
        </motion.div>
      </div>
    </div>
  );
}

function BoardView({ 
  board, 
  notes, 
  user, 
  profile,
  isButterflyActive,
  onEditSettings,
  onUpdateNote,
  onDeleteNote,
  onToggleNoteLike,
  onCompleteStudy
}: { 
  board: Board; 
  notes: Note[]; 
  user: FirebaseUser | null;
  profile: UserProfile | null;
  isButterflyActive: boolean;
  onEditSettings: () => void;
  onUpdateNote: (noteId: string, content: string) => void;
  onDeleteNote: (noteId: string) => void;
  onToggleNoteLike: (noteId: string) => void;
  onCompleteStudy: (topic: string, durationMs: number) => void;
}) {
  const [activeTab, setActiveTab] = useState<'all' | 'info' | 'doubt' | 'popular'>('all');
  const [showAddNote, setShowAddNote] = useState(false);
  const [noteType, setNoteType] = useState<NoteType>('info');
  const [doubtCategory, setDoubtCategory] = useState<DoubtCategory>('Resources needed');

  // Study Mode State
  const [isStudying, setIsStudying] = useState(false);
  const [studyTopic, setStudyTopic] = useState('');
  const [studyElapsed, setStudyElapsed] = useState(0);
  const studyTimerRef = useRef<any>(null);

  useEffect(() => {
    if (isStudying) {
      studyTimerRef.current = setInterval(() => {
        setStudyElapsed(prev => prev + 1);
      }, 1000);
    } else {
      if (studyTimerRef.current) clearInterval(studyTimerRef.current);
    }
    return () => {
      if (studyTimerRef.current) clearInterval(studyTimerRef.current);
    };
  }, [isStudying]);

  const formatTime = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const startStudying = (topic: string) => {
     if (!topic) {
       toast.error("Enter a topic first!");
       return;
     }
     setStudyTopic(topic);
     setStudyElapsed(0);
     setIsStudying(true);
  };

  const completeStudying = () => {
     onCompleteStudy(studyTopic, studyElapsed * 1000);
     setIsStudying(false);
     setStudyTopic('');
     setStudyElapsed(0);
     toast.success("Focus cycle complete! Nexus updated.");
  };

  const resetStudying = () => {
    setStudyElapsed(0);
    toast.success("Timer reset!");
  };

  const filteredNotes = notes
    .filter(n => {
      if (activeTab === 'all' || activeTab === 'popular') return true;
      return n.type === activeTab;
    })
    .sort((a, b) => {
      if (activeTab === 'popular') return (b.likes || 0) - (a.likes || 0);
      return 0; // maintain original order (orderBy createdAt desc from Firestore)
    });

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = e.target as any;
    const content = target.content.value;
    if (!content) return;

    try {
      await addDoc(collection(db, `boards/${board.id}/notes`), {
        boardId: board.id,
        type: noteType,
        content,
        category: noteType === 'doubt' ? doubtCategory : 'None',
        authorId: user?.uid,
        authorName: user?.displayName || 'User',
        createdAt: serverTimestamp(),
        isResolved: false,
        links: [],
      });
      setShowAddNote(false);
      toast.success('Note pinned!');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'notes');
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-10">
        <div>
          <div className="flex flex-col gap-1 mb-2">
            <h1 className={cn(
              "text-[32px] font-bold tracking-tight transition-colors duration-1000",
              isButterflyActive ? "text-accent-cyan" : "text-text-primary"
            )}>
              {board.name}
            </h1>
            <div className="flex items-center gap-3">
              <span className="px-3 py-1 bg-white/5 rounded-lg text-[10px] font-bold uppercase tracking-[2px] text-accent-cyan border border-accent-cyan/20">
                {board.course}
              </span>
              <span className="px-3 py-1 bg-accent-pink/5 rounded-lg text-[10px] font-bold uppercase tracking-[2px] text-accent-pink border border-accent-pink/20 shadow-[0_0_15px_rgba(255,0,255,0.1)]">
                {board.subject}
              </span>
              {board.createdBy === user?.uid && (
                <button 
                  onClick={onEditSettings}
                  className="p-1 px-2.5 hover:bg-white/5 rounded-lg text-text-dim hover:text-accent-cyan transition-all flex items-center gap-2 border border-transparent hover:border-accent-cyan/20"
                >
                  <Layout className="w-3.5 h-3.5" />
                  <span className="text-[10px] uppercase tracking-[2px] font-bold">Settings</span>
                </button>
              )}
            </div>
          </div>
          <div className="text-text-dim flex items-center gap-5 text-xs">
            <span className="flex items-center gap-1.5"><Users className="w-3.5 h-3.5" /> {board.members.length} Members</span>
            <span className="flex items-center gap-1.5 cursor-pointer hover:text-text-primary group" onClick={() => {
              const url = `${window.location.origin}/board/${board.id}`;
              navigator.clipboard.writeText(url).then(() => {
                toast.success('Invite link copied to clipboard!');
              }).catch(() => {
                toast.error('Failed to copy link. Try copying the ID: ' + board.id);
              });
            }}>
              <LinkIcon className="w-3.5 h-3.5 group-hover:rotate-12 transition-transform" /> Invite Link
            </span>
          </div>
        </div>

        <div className="flex items-center gap-8">
          {/* Study Control Portal */}
          <div className={cn(
            "p-1.5 rounded-2xl border transition-all duration-500 flex items-center gap-4",
            isStudying ? "bg-accent-cyan/5 border-accent-cyan/20 pr-4" : "bg-transparent border-transparent"
          )}>
             {!isStudying ? (
               <div className="flex items-center gap-4">
                 <div className="relative">
                   <input 
                     type="text"
                     id="studyTopicInput"
                     placeholder="What are you mastering today?"
                     className="bg-bg border-2 border-border rounded-2xl px-6 py-3 text-sm focus:outline-none focus:border-accent-pink/50 w-64 shadow-inner transition-all"
                     onKeyDown={(e) => {
                       if (e.key === 'Enter') startStudying((e.target as HTMLInputElement).value);
                     }}
                   />
                   <div className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-text-dim uppercase tracking-widest opacity-30">ENTER</div>
                 </div>
                 <Button 
                   onClick={() => {
                      const input = document.getElementById('studyTopicInput') as HTMLInputElement;
                      startStudying(input.value);
                   }}
                   variant="secondary"
                   className="py-3 px-8 text-xs font-black uppercase tracking-[3px] bg-accent-pink text-black hover:bg-accent-pink hover:scale-105 shadow-[0_0_20px_rgba(255,0,255,0.2)] transition-all"
                 >
                   Self Study
                 </Button>
               </div>
             ) : (
               <>
                 <div className="px-5 py-3 bg-accent-cyan text-black rounded-xl text-[11px] font-black tracking-widest uppercase italic animate-pulse shadow-neon">
                    FOCUSING
                 </div>
                 <div className="flex flex-col min-w-[140px]">
                    <span className="text-sm font-bold truncate text-accent-cyan italic">"{studyTopic}"</span>
                    <span className="text-[12px] font-mono text-text-primary tracking-widest">{formatTime(studyElapsed)}</span>
                 </div>
                 <div className="flex items-center gap-2">
                    <button 
                      onClick={resetStudying}
                      className="p-3 bg-white/5 hover:bg-white/10 rounded-xl transition-all text-text-dim border border-white/5 group"
                      title="Reset Timer"
                    >
                      <Clock className="w-4 h-4 group-hover:rotate-180 transition-transform duration-500" />
                    </button>
                    <Button 
                      onClick={completeStudying} 
                      variant="accent-cyan" 
                      className="py-3 px-8 text-xs uppercase tracking-[3px] font-black italic shadow-neon"
                    >
                       Completed
                    </Button>
                 </div>
               </>
             )}
          </div>

          <div className="flex bg-card-bg border border-border p-1 rounded-full">
            {(['all', 'popular', 'info', 'doubt'] as const).map(tab => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={cn(
                  "px-4 py-1.5 rounded-full text-xs font-semibold transition-all capitalize",
                  activeTab === tab ? "bg-white/5 text-text-primary border border-border" : "text-text-dim hover:text-text-primary hover:bg-white/5"
                )}
              >
                {tab}
              </button>
            ))}
          </div>
          <Button onClick={() => setShowAddNote(true)} variant="accent-cyan" className="flex items-center gap-2 px-6">
            <Plus className="w-4 h-4" /> Pin Note
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {/* Big Stopwatch Overlay */}
        <AnimatePresence>
          {isStudying && (
            <motion.div 
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 1.2 }}
              className="fixed bottom-20 right-20 z-50 pointer-events-none"
            >
              <div className="relative flex items-center justify-center">
                 <div className="absolute inset-0 bg-accent-cyan/10 blur-[100px] rounded-full animate-pulse" />
                 <div className="relative bg-black/60 backdrop-blur-3xl border-2 border-accent-cyan/30 rounded-full w-64 h-64 flex flex-col items-center justify-center shadow-[0_0_100px_rgba(0,245,255,0.15)]">
                    <div className="text-[10px] uppercase tracking-[4px] font-black text-accent-cyan mb-2 opacity-60">NEXUS WATCH</div>
                    <div className="text-5xl font-mono font-black italic tracking-tighter text-text-primary">
                       {formatTime(studyElapsed)}
                    </div>
                    <div className="mt-4 px-4 py-1.5 bg-accent-cyan/10 border border-accent-cyan/20 rounded-full text-[9px] font-bold uppercase tracking-widest text-accent-cyan">
                       STAY FOCUSED
                    </div>
                 </div>
                 <motion.div 
                   animate={{ rotate: 360 }}
                   transition={{ duration: 10, repeat: Infinity, ease: "linear" }}
                   className="absolute inset-0 border-2 border-dashed border-accent-cyan/20 rounded-full m-4"
                 />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence mode="popLayout">
          {filteredNotes.length === 0 ? (
            <div className="col-span-full py-20 text-center text-text-dim italic">No notes pinned yet.</div>
          ) : (
            filteredNotes.map(note => (
              <NoteCard 
                key={note.id} 
                note={note} 
                board={board} 
                user={user} 
                isButterflyActive={isButterflyActive} 
                onUpdate={onUpdateNote}
                onDelete={onDeleteNote}
                onToggleLike={onToggleNoteLike}
              />
            ))
          )}
        </AnimatePresence>
      </div>

      {showAddNote && (
        <div className="fixed inset-0 bg-bg/80 backdrop-blur-md z-50 flex items-center justify-center p-6">
          <motion.div 
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="w-full max-w-xl bg-card-bg border border-border rounded-2xl p-8 shadow-neon"
          >
            <div className="flex items-center justify-between mb-8">
              <h2 className="text-2xl font-bold">Pin a Note</h2>
              <button onClick={() => setShowAddNote(false)} className="text-text-dim hover:text-text-primary"><X /></button>
            </div>
            
            <div className="grid grid-cols-2 gap-4 mb-8">
              <button 
                onClick={() => setNoteType('info')}
                className={cn(
                  "p-5 rounded-xl border transition-all text-left",
                  noteType === 'info' ? "bg-accent-yellow/10 border-accent-yellow text-accent-yellow" : "bg-bg border-border text-text-dim"
                )}
              >
                <FileText className="w-6 h-6 mb-2" />
                <div className="font-bold">Info Note</div>
                <div className="text-[10px] uppercase opacity-60 tracking-widest mt-1">Yellow</div>
              </button>
              <button 
                onClick={() => setNoteType('doubt')}
                className={cn(
                  "p-5 rounded-xl border transition-all text-left",
                  noteType === 'doubt' ? "bg-accent-pink/10 border-accent-pink text-accent-pink" : "bg-bg border-border text-text-dim"
                )}
              >
                <MessageCircle className="w-6 h-6 mb-2" />
                <div className="font-bold">Doubt Note</div>
                <div className="text-[10px] uppercase opacity-60 tracking-widest mt-1">Pink</div>
              </button>
            </div>

            <form onSubmit={handleAddNote} className="space-y-6">
              {noteType === 'doubt' && (
                <div>
                  <label className="block text-[10px] uppercase tracking-[2px] text-text-dim mb-3">Category</label>
                  <div className="grid grid-cols-3 gap-2">
                    {['Resources needed', 'Solution to problem', 'Advice needed'].map(cat => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setDoubtCategory(cat as DoubtCategory)}
                        className={cn(
                          "px-3 py-2 rounded-lg text-[10px] text-center transition-all border",
                          doubtCategory === cat ? "bg-accent-pink border-accent-pink text-black font-bold" : "bg-bg border-border text-text-dim hover:border-text-dim/50"
                        )}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div>
                <label className="block text-[10px] uppercase tracking-[2px] text-text-dim mb-3">Content</label>
                <textarea 
                  name="content" 
                  required 
                  placeholder={noteType === 'info' ? "Share a resource, link, or insight..." : "What are you confused about?"}
                  className="w-full bg-bg border border-border rounded-xl py-3 px-4 h-32 focus:outline-none focus:border-accent-cyan/50 text-[14px]"
                />
              </div>
              <Button type="submit" variant={noteType === 'info' ? 'accent-yellow' : 'accent-pink'} className="w-full py-4 text-sm font-bold uppercase tracking-widest">Pin to Board</Button>
            </form>
          </motion.div>
        </div>
      )}
    </div>
  );
}

const NoteCard: React.FC<{ 
  note: Note; 
  board: Board; 
  user: FirebaseUser | null;
  isButterflyActive: boolean;
  onUpdate: (id: string, content: string) => void;
  onDelete: (id: string) => void;
  onToggleLike: (id: string) => void;
}> = ({ 
  note, 
  board, 
  user,
  isButterflyActive,
  onUpdate,
  onDelete,
  onToggleLike
}) => {
  const [showDetails, setShowDetails] = useState(false);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [isEditing, setIsEditing] = useState(false);
  const [editContent, setEditContent] = useState(note.content);

  // Keep edit content in sync when Firestore note changes, if not currently editing
  useEffect(() => {
    if (!isEditing) {
      setEditContent(note.content);
    }
  }, [note.content, isEditing]);

  useEffect(() => {
    const q = query(
      collection(db, `boards/${board.id}/notes/${note.id}/answers`),
      orderBy('upvotes', 'desc'),
      orderBy('createdAt', 'desc')
    );
    const unsub = onSnapshot(q, (snap) => {
      setAnswers(snap.docs.map(d => ({ id: d.id, ...d.data() } as Answer)));
    });
    return unsub;
  }, [showDetails, note.id, board.id]);

  const handlePostAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = e.target as any;
    const content = target.content.value;
    if (!content) return;

    try {
      // 1. Add answer
      await addDoc(collection(db, `boards/${board.id}/notes/${note.id}/answers`), {
        noteId: note.id,
        boardId: board.id,
        content,
        authorId: user?.uid,
        authorName: user?.displayName || 'User',
        createdAt: serverTimestamp(),
        upvotes: 0,
        downvotes: 0,
        voters: {},
      });

      // 2. Trigger Butterfly Effect on the board
      await updateDoc(doc(db, 'boards', board.id), {
        'themeTrigger.lastAnsweredNoteId': note.id,
        'themeTrigger.triggerTime': serverTimestamp(),
        'themeTrigger.version': increment(1)
      });
      
      // 3. Mark note as resolved if it was a doubt
      if (!note.isResolved) {
        await updateDoc(doc(db, `boards/${board.id}/notes`, note.id), {
          isResolved: true
        });
      }

      target.content.value = '';
      toast.success('Doubt Cleared!');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'answers');
    }
  };

  const voteAnswer = async (answerId: string, type: 1 | -1) => {
    if (!user) return;
    try {
      const answerRef = doc(db, `boards/${board.id}/notes/${note.id}/answers`, answerId);
      await runTransaction(db, async (transaction) => {
        const snap = await transaction.get(answerRef);
        if (!snap.exists()) return;
        const data = snap.data() as Answer;
        const currentVote = data.voters?.[user.uid] || 0;
        
        let newUpvotes = data.upvotes;
        let newDownvotes = data.downvotes;
        const newVoters = { ...(data.voters || {}) };

        if (currentVote === type) {
          // Remove vote
          if (type === 1) newUpvotes--;
          else newDownvotes--;
          delete newVoters[user.uid];
        } else {
          // Change or add vote
          if (currentVote === 1) newUpvotes--;
          if (currentVote === -1) newDownvotes--;
          
          if (type === 1) newUpvotes++;
          else newDownvotes++;
          newVoters[user.uid] = type;
        }

        transaction.update(answerRef, { upvotes: newUpvotes, downvotes: newDownvotes, voters: newVoters });
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'answers');
    }
  };

  return (
    <>
      <motion.div
        layout
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        whileHover={{ y: -5, scale: 1.02 }}
        onClick={() => setShowDetails(true)}
        className={cn(
          "note-card cursor-pointer flex flex-col group min-h-[160px] moving-ui-element",
          note.type === 'info' ? "note-info" : "note-doubt",
          note.isResolved && "opacity-80 shadow-none border-dashed"
        )}
      >
        <div className="flex items-center justify-between mb-3 text-[10px] font-bold uppercase tracking-widest">
          <span className={cn(note.type === 'info' ? "text-accent-yellow" : "text-accent-pink")}>
            {note.type === 'info' ? 'Info Note' : `${note.category}`}
          </span>
          <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
            {(user?.uid === note.authorId) && (
              <button 
                onClick={(e) => { e.stopPropagation(); setIsEditing(true); }}
                className="p-1 hover:bg-white/10 rounded text-text-dim hover:text-accent-cyan"
              >
                <Edit className="w-3 h-3" />
              </button>
            )}
            {(user?.uid === note.authorId) && (
              <button 
                onClick={(e) => { e.stopPropagation(); onDelete(note.id); }}
                className="p-1 hover:bg-white/10 rounded text-text-dim hover:text-red-400"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
        
        {isEditing ? (
          <div onClick={(e) => e.stopPropagation()} className="mb-5">
            <textarea 
              autoFocus
              className="w-full bg-bg border border-accent-cyan/30 rounded-lg p-3 text-[14px] text-text-primary focus:outline-none h-24 mb-2"
              value={editContent}
              onChange={(e) => setEditContent(e.target.value)}
            />
            <div className="flex gap-2">
              <button 
                onClick={() => { onUpdate(note.id, editContent); setIsEditing(false); }}
                className="px-3 py-1 bg-accent-cyan text-black rounded text-[10px] font-bold uppercase"
              >
                Save
              </button>
              <button 
                onClick={() => { setIsEditing(false); setEditContent(note.content); }}
                className="px-3 py-1 bg-white/10 text-text-dim rounded text-[10px] font-bold uppercase"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <h3 className={cn(
            "text-[15px] font-medium leading-[1.5] mb-5 text-text-primary transition-all duration-700",
            note.isResolved && "text-cleared"
          )}>
            {note.content}
          </h3>
        )}
        <div className="mt-auto pt-4 border-t border-border flex justify-between items-center group-hover:border-text-dim/20 transition-colors">
          <button 
            onClick={(e) => { e.stopPropagation(); onToggleLike(note.id); }}
            className={cn(
              "flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest transition-all",
              note.likedBy?.[user?.uid || ''] ? "text-accent-cyan" : "text-text-dim hover:text-text-primary"
            )}
          >
            <ThumbsUp className={cn("w-3.5 h-3.5", note.likedBy?.[user?.uid || ''] && "fill-accent-cyan/20")} />
            {note.likes || 0}
          </button>
          <div className="flex items-center gap-3">
            <span className="text-[10px] text-text-dim truncate max-w-[80px]">{note.authorName}</span>
            <div className="flex gap-2">
              {note.type === 'doubt' && (
                <div className="bg-bg px-2 py-1 rounded-lg text-[10px] text-text-dim flex items-center gap-1.5 border border-border">
                    <span className={note.isResolved ? "text-accent-cyan" : ""}>▲ {answers.reduce((acc, a) => acc + a.upvotes, 0)}</span>
                    <span>▼</span>
                </div>
              )}
              {note.pdfUrl && <span className="text-accent-cyan text-xs">📎</span>}
            </div>
          </div>
        </div>
        {note.type === 'doubt' && (
          <div className="mt-4 flex gap-2">
             <Button variant="ghost" className="w-full text-[10px] font-bold py-2 border border-white/10">HELP CLEAR DOUBT</Button>
          </div>
        )}
      </motion.div>

      <AnimatePresence>
        {showDetails && (
          <div className="fixed inset-0 bg-bg/80 backdrop-blur-md z-50 flex items-center justify-end">
            <motion.div 
              initial={{ x: '100%', opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: '100%', opacity: 0 }}
              className="w-full max-w-2xl h-full bg-card-bg border-l border-border p-10 overflow-y-auto flex flex-col shadow-2xl"
            >
              <div className="flex items-center justify-between mb-10">
                <Button variant="ghost" onClick={() => setShowDetails(false)} className="p-2">
                  <X className="w-6 h-6" />
                </Button>
                <div className="flex items-center gap-4">
                  <Button variant="secondary" className="p-2 h-10 w-10 flex items-center justify-center rounded-full"><Volume2 className="w-5 h-5" /></Button>
                  <Button variant="secondary" className="p-2 h-10 w-10 flex items-center justify-center rounded-full"><Clock className="w-5 h-5" /></Button>
                </div>
              </div>

              <div className={cn(
                "p-8 rounded-3xl mb-12",
                note.type === 'info' ? "bg-accent-yellow/5 border border-accent-yellow/20" : "bg-accent-pink/5 border border-accent-pink/20"
              )}>
                <div className="flex items-center gap-2 mb-4">
                  <span className={cn(
                    "px-2 py-1 rounded text-[9px] font-bold uppercase tracking-widest",
                    note.type === 'info' ? "bg-accent-yellow text-black" : "bg-accent-pink text-white"
                  )}>{note.type === 'info' ? 'Resource' : 'Doubt'}</span>
                  <span className="text-text-dim/60 text-[10px] uppercase tracking-widest">{note.category}</span>
                </div>
                <p className="text-xl leading-relaxed mb-6 italic text-text-primary">"{note.content}"</p>
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-border flex items-center justify-center">
                    <span className="text-[10px] text-text-dim">{note.authorName[0]}</span>
                  </div>
                  <span className="text-sm font-medium text-text-primary">{note.authorName}</span>
                </div>
              </div>

              {note.type === 'doubt' && (
                <div className="flex-1 flex flex-col">
                  <h3 className="text-[10px] font-bold uppercase tracking-widest text-text-dim mb-6 flex items-center gap-2">
                    <MessageCircle className="w-4 h-4" /> Answers ({answers.length})
                  </h3>
                  <div className="space-y-4 mb-10 flex-1 overflow-y-auto pr-2">
                    {answers.map(ans => (
                      <div key={ans.id} className="p-5 rounded-2xl bg-bg border border-border">
                        <div className="flex items-center justify-between mb-3">
                          <div className="flex items-center gap-2">
                            <div className="w-6 h-6 rounded-full bg-border flex items-center justify-center">
                              <span className="text-[8px]">{ans.authorName[0]}</span>
                            </div>
                            <span className="text-xs font-bold">{ans.authorName}</span>
                          </div>
                          <div className="flex items-center gap-4">
                            <button 
                              onClick={() => voteAnswer(ans.id, 1)}
                              className={cn("flex items-center gap-1.5 text-[11px] transition-colors", ans.voters?.[user?.uid || ''] === 1 ? "text-accent-cyan" : "text-text-dim")}
                            >
                              <ThumbsUp className="w-3.5 h-3.5" /> {ans.upvotes}
                            </button>
                            <button 
                              onClick={() => voteAnswer(ans.id, -1)}
                              className={cn("flex items-center gap-1.5 text-[11px] transition-colors", ans.voters?.[user?.uid || ''] === -1 ? "text-accent-pink" : "text-text-dim")}
                            >
                              <ThumbsDown className="w-3.5 h-3.5" /> {ans.downvotes}
                            </button>
                          </div>
                        </div>
                        <p className="text-sm text-text-primary/80 leading-relaxed">{ans.content}</p>
                      </div>
                    ))}
                    {answers.length === 0 && (
                      <div className="text-center py-10 text-text-dim/20 italic text-sm">No answers yet. Share your knowledge!</div>
                    )}
                  </div>

                  <div className="mt-auto sticky bottom-0 pt-4 bg-card-bg">
                    <form onSubmit={handlePostAnswer} className="relative">
                      <input 
                        name="content"
                        required
                        placeholder="Type your answer..."
                        className="w-full bg-bg border border-border rounded-2xl py-4 pl-6 pr-14 focus:outline-none focus:border-accent-cyan transition-all text-sm"
                      />
                      <button 
                        type="submit"
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-2 bg-accent-cyan rounded-xl text-black hover:scale-110 transition-transform"
                      >
                        <Send className="w-5 h-5" />
                      </button>
                    </form>
                  </div>
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
