
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createRoot } from 'react-dom/client';

type Feature = "TimeBlocks" | "Timers" | "Stopwatch" | "DeepFocus";

interface Lap {
    id: number;
    time: string;
}

interface TimerInstance {
    id: string;
    name: string;
    initialDuration: number; // in seconds
    remainingTime: number; // in seconds
    isRunning: boolean;
    intervalId?: number; // Changed from NodeJS.Timeout
}

interface TaskBlock {
    id: string;
    day: string; // e.g., "Mon", "Tue"
    startTime: number; // Hour (0-23)
    endTime: number; // Hour (0-23)
    taskName: string;
    color: string;
}

// Helper to get date string in YYYY-MM-DD format
const getDateString = (date: Date): string => {
    return date.toISOString().split('T')[0];
};

const App: React.FC = () => {
    const [activeTab, setActiveTab] = useState<Feature>("Stopwatch");

    // State for Daily Progress
    const [dailyGoalHours, setDailyGoalHours] = useState<number>(() => {
        const savedGoal = localStorage.getItem('dailyGoalHours');
        return savedGoal ? parseFloat(savedGoal) : 1;
    });
    const [progressData, setProgressData] = useState<{ [date: string]: number }>(() => {
        const savedData = localStorage.getItem('progressData');
        return savedData ? JSON.parse(savedData) : {};
    });
    const [currentStreak, setCurrentStreak] = useState<number>(() => {
        const savedStreak = localStorage.getItem('currentStreak');
        return savedStreak ? parseInt(savedStreak, 10) : 0;
    });
    const [showGoalModal, setShowGoalModal] = useState(false);
    const [newGoalInput, setNewGoalInput] = useState<string>(dailyGoalHours.toString());

    const todayString = getDateString(new Date());
    const yesterdayString = getDateString(new Date(Date.now() - 86400000));

    const completedMinutesToday = progressData[todayString] || 0;
    const completedMinutesYesterday = progressData[yesterdayString] || 0;

    useEffect(() => {
        // Initialize today's progress if not present
        const currentProgressData = progressData; // Use the initialized value
        if (currentProgressData[todayString] === undefined) {
            setProgressData(prev => ({ ...prev, [todayString]: 0 }));
        }

        // Calculate initial streak from today backwards
        let initialCalculatedStreak = 0;
        let dateToScan = new Date();
        const goalForInitialScan = dailyGoalHours; // Initialized dailyGoalHours state
        // Use currentProgressData for the scan, it might be updated by the line above if todayString was undefined
        const progressForInitialScan = currentProgressData[todayString] === undefined ? 
                                       {...currentProgressData, [todayString]: 0 } : 
                                       currentProgressData;

        while (true) {
            const dateStr = getDateString(dateToScan);
            const dayProgress = progressForInitialScan[dateStr] || 0;
            if (dayProgress >= goalForInitialScan * 60) {
                initialCalculatedStreak++;
                dateToScan.setDate(dateToScan.getDate() - 1);
            } else {
                // If today's progress doesn't meet the goal, the streak is 0 unless it's the very first day.
                // The loop structure correctly handles this: if today isn't a success, streak remains 0.
                // If today IS a success, it increments, then checks yesterday, etc.
                // An edge case: if we are checking today and it's not a success, and today *is* dateStr, streak will be 0. Correct.
                // if (dateStr === todayString && dayProgress < goalForInitialScan * 60) {
                //    initialCalculatedStreak = 0; // Explicitly ensure if today fails, streak is 0 from start
                // }
                break;
            }
        }
        setCurrentStreak(initialCalculatedStreak);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []); // This effect is for *initial* setup. dailyGoalHours and progressData are effectively read once.


    useEffect(() => {
        localStorage.setItem('dailyGoalHours', dailyGoalHours.toString());
    }, [dailyGoalHours]);

    useEffect(() => {
        localStorage.setItem('progressData', JSON.stringify(progressData));
    }, [progressData]);
    
    useEffect(() => {
        localStorage.setItem('currentStreak', currentStreak.toString());
    }, [currentStreak]);


    const addCompletedMinutes = useCallback((minutes: number) => {
        setProgressData(prevData => {
            const currentTodayMinutes = prevData[todayString] || 0;
            const newTotalTodayMinutes = currentTodayMinutes + minutes;
            const updatedData = { ...prevData, [todayString]: newTotalTodayMinutes };

            // Recalculate streak based on the new total for today and existing daily goal
            let recalculatedStreak = 0;
            let dateToCheck = new Date(); // Start checking from today

            while (true) {
                const dateStr = getDateString(dateToCheck);
                // For today, use newTotalTodayMinutes. For past days, use data from updatedData (which reflects prevData).
                const progressForDay = (dateStr === todayString) ? newTotalTodayMinutes : (updatedData[dateStr] || 0);

                if (progressForDay >= dailyGoalHours * 60) {
                    recalculatedStreak++;
                    dateToCheck.setDate(dateToCheck.getDate() - 1); // Move to previous day
                } else {
                    break; // Streak broken
                }
            }
            setCurrentStreak(recalculatedStreak);
            return updatedData; // Crucial: return the new state
        });
    }, [todayString, dailyGoalHours, setCurrentStreak]); // Removed progressData from deps as it's correctly handled via setProgressData updater function


    const handleSetDailyGoal = () => {
        const newGoal = parseFloat(newGoalInput);
        if (!isNaN(newGoal) && newGoal > 0) {
            setDailyGoalHours(newGoal);
            // After setting the new goal, recalculate the streak based on existing progressData
            // Use a snapshot of progressData for this calculation
            setProgressData(currentProgressDataSnapshot => {
                let calculatedStreak = 0;
                let checkDate = new Date();
                while (true) {
                    const checkDateStr = getDateString(checkDate);
                    const dayProgress = currentProgressDataSnapshot[checkDateStr] || 0;
                    if (dayProgress >= newGoal * 60) { // Check against the new goal
                        calculatedStreak++;
                        checkDate.setDate(checkDate.getDate() - 1);
                    } else {
                        break;
                    }
                }
                setCurrentStreak(calculatedStreak); // Update streak based on new goal
                return currentProgressDataSnapshot; // Return unchanged progressData, only streak updates
            });
            setShowGoalModal(false);
        } else {
            alert("Please enter a valid positive number for the goal.");
        }
    };


    const renderFeature = () => {
        switch (activeTab) {
            case "TimeBlocks":
                return <TimeBlocksView />;
            case "Timers":
                return <TimersView />;
            case "Stopwatch":
                return <StopwatchView />;
            case "DeepFocus":
                return <DeepFocusView addCompletedMinutes={addCompletedMinutes} />;
            default:
                return <p>Select a feature</p>;
        }
    };

    return (
        <>
            <header>
                <h1>FocusFlow</h1>
            </header>
            <main>
                <DailyProgressView
                    dailyGoalHours={dailyGoalHours}
                    completedMinutesToday={completedMinutesToday}
                    completedMinutesYesterday={completedMinutesYesterday}
                    streakDays={currentStreak}
                    onEditGoal={() => { setNewGoalInput(dailyGoalHours.toString()); setShowGoalModal(true); }}
                />
                 {showGoalModal && (
                    <div className="modal" style={{ display: 'flex' }}>
                        <div className="modal-content">
                            <div className="modal-header">
                                <h2>Set Daily Goal</h2>
                                <button onClick={() => setShowGoalModal(false)} className="close-button" aria-label="Close modal">&times;</button>
                            </div>
                            <div className="input-group">
                                <label htmlFor="dailyGoalInput">Goal in hours (e.g., 1.5 for 1h 30m)</label>
                                <input
                                    type="number"
                                    id="dailyGoalInput"
                                    value={newGoalInput}
                                    onChange={e => setNewGoalInput(e.target.value)}
                                    min="0.1"
                                    step="0.1"
                                    aria-describedby="goalInputDescription"
                                />
                                <small id="goalInputDescription" className="input-description">Set your daily focus target in hours.</small>
                            </div>
                            <div className="controls" style={{ justifyContent: 'flex-end', display: 'flex', marginTop: '1rem' }}>
                                <button onClick={handleSetDailyGoal}>Set Goal</button>
                            </div>
                        </div>
                    </div>
                )}
                <nav>
                    {(["TimeBlocks", "Timers", "Stopwatch", "DeepFocus"] as Feature[]).map((tab) => (
                        <button
                            key={tab}
                            onClick={() => setActiveTab(tab)}
                            className={activeTab === tab ? 'active' : ''}
                            aria-pressed={activeTab === tab}
                        >
                            {tab.replace(/([A-Z])/g, ' $1').trim()}
                        </button>
                    ))}
                </nav>
                <div className="feature-container">
                    {renderFeature()}
                </div>
            </main>
        </>
    );
};


interface DailyProgressProps {
    dailyGoalHours: number;
    completedMinutesToday: number;
    completedMinutesYesterday: number;
    streakDays: number;
    onEditGoal: () => void;
}

const DailyProgressView: React.FC<DailyProgressProps> = ({
    dailyGoalHours,
    completedMinutesToday,
    completedMinutesYesterday,
    streakDays,
    onEditGoal
}) => {
    const radius = 50;
    const strokeWidth = 10;
    const normalizedRadius = radius - strokeWidth / 2;
    const circumference = normalizedRadius * 2 * Math.PI;

    const goalInMinutes = dailyGoalHours * 60;
    const progressPercentage = goalInMinutes > 0 ? Math.min(completedMinutesToday / goalInMinutes, 1) : 0;
    const strokeDashoffset = circumference - progressPercentage * circumference;

    return (
        <div className="daily-progress-card" aria-labelledby="daily-progress-title">
            <div className="daily-progress-header">
                <h2 id="daily-progress-title">Daily progress</h2>
                <button onClick={onEditGoal} className="edit-goal-button" aria-label="Edit daily goal">
                    <span role="img" aria-label="pencil icon">✎</span>
                </button>
            </div>
            <div className="progress-metrics">
                <div className="metric-item">
                    <span className="metric-value">{completedMinutesYesterday}</span>
                    <span className="metric-label">minutes</span>
                    <span className="metric-period">Yesterday</span>
                </div>
                <div className="metric-item daily-goal-visual">
                    <svg height={radius * 2} width={radius * 2} viewBox={`0 0 ${radius*2} ${radius*2}`} aria-hidden="true">
                        <circle
                            className="progress-ring-bg"
                            strokeWidth={strokeWidth}
                            fill="transparent"
                            r={normalizedRadius}
                            cx={radius}
                            cy={radius}
                        />
                        <circle
                            className="progress-ring-fg"
                            strokeWidth={strokeWidth}
                            strokeDasharray={circumference + ' ' + circumference}
                            style={{ strokeDashoffset }}
                            fill="transparent"
                            r={normalizedRadius}
                            cx={radius}
                            cy={radius}
                        />
                        <text x="50%" y="50%" dy=".3em" textAnchor="middle" className="progress-goal-text">
                            {dailyGoalHours % 1 === 0 ? dailyGoalHours : dailyGoalHours.toFixed(1)}
                        </text>
                         <text x="50%" y="65%" dy=".3em" textAnchor="middle" className="progress-goal-unit-text">
                            hour{dailyGoalHours !== 1 ? 's' : ''}
                        </text>
                    </svg>
                     <span className="metric-period" style={{marginTop: '0.5rem'}}>Daily goal</span>
                </div>
                <div className="metric-item">
                    <span className="metric-value">{streakDays}</span>
                    <span className="metric-label">days</span>
                     <span className="metric-period">Streak</span>
                </div>
            </div>
            <div className="completed-today" aria-live="polite">
                Completed today: {completedMinutesToday} minutes
            </div>
        </div>
    );
};


// --- Stopwatch ---
const StopwatchView: React.FC = () => {
    const [time, setTime] = useState(0); // in milliseconds
    const [isRunning, setIsRunning] = useState(false);
    const [laps, setLaps] = useState<Lap[]>([]);
    const timerRef = useRef<number | null>(null); // Changed from NodeJS.Timeout
    const lapIdCounterRef = useRef(0);

    useEffect(() => {
        if (isRunning) {
            timerRef.current = window.setInterval(() => { // Added window.
                setTime(prevTime => prevTime + 10); // Update every 10ms for hundredths of a second
            }, 10);
        } else if (timerRef.current) {
            clearInterval(timerRef.current);
        }
        return () => {
            if (timerRef.current) clearInterval(timerRef.current);
        };
    }, [isRunning]);

    const formatTime = (ms: number): string => {
        const minutes = Math.floor(ms / 60000);
        const seconds = Math.floor((ms % 60000) / 1000);
        const hundredths = Math.floor((ms % 1000) / 10);
        return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
    };

    const handleStartStop = () => setIsRunning(!isRunning);
    const handleReset = () => {
        setIsRunning(false);
        setTime(0);
        setLaps([]);
        lapIdCounterRef.current = 0;
    };
    const handleLap = () => {
        if (!isRunning && time === 0) return; // Don't add lap if not started or reset
        setLaps(prevLaps => [{ id: lapIdCounterRef.current++, time: formatTime(time) }, ...prevLaps]);
    };

    return (
        <>
            <h2 className="feature-title">Stopwatch</h2>
            <div className="timer-display" aria-live="polite" aria-atomic="true">{formatTime(time)}</div>
            <div className="controls" style={{ textAlign: 'center' }}>
                <button onClick={handleStartStop} aria-label={isRunning ? "Pause stopwatch" : "Start stopwatch"}>
                    {isRunning ? 'Pause' : 'Start'}
                </button>
                <button onClick={handleLap} className="secondary" disabled={!isRunning && time === 0} aria-label="Record lap time">
                    Lap
                </button>
                <button onClick={handleReset} className="danger" disabled={!isRunning && time === 0} aria-label="Reset stopwatch">
                    Reset
                </button>
            </div>
            {laps.length > 0 && (
                <ul className="laps-list" aria-label="Lap times">
                    {laps.map((lap, index) => (
                        <li key={lap.id}>
                            <span className="lap-number">Lap {laps.length - index}</span>
                            <span>{lap.time}</span>
                        </li>
                    ))}
                </ul>
            )}
        </>
    );
};

// --- Timers ---
const TimersView: React.FC = () => {
    const [timers, setTimers] = useState<TimerInstance[]>([]);
    const [newTimerName, setNewTimerName] = useState('');
    const [newTimerHours, setNewTimerHours] = useState(0);
    const [newTimerMinutes, setNewTimerMinutes] = useState(5);
    const [newTimerSeconds, setNewTimerSeconds] = useState(0);

    const formatTimerTime = (totalSeconds: number): string => {
        const h = Math.floor(totalSeconds / 3600);
        const m = Math.floor((totalSeconds % 3600) / 60);
        const s = totalSeconds % 60;
        return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    };

    const addTimer = () => {
        const totalSeconds = newTimerHours * 3600 + newTimerMinutes * 60 + newTimerSeconds;
        if (totalSeconds <= 0) {
            alert("Please set a duration greater than 0.");
            return;
        }
        const newTimer: TimerInstance = {
            id: crypto.randomUUID(),
            name: newTimerName || `Timer ${timers.length + 1}`,
            initialDuration: totalSeconds,
            remainingTime: totalSeconds,
            isRunning: false,
        };
        setTimers(prev => [...prev, newTimer]);
        setNewTimerName('');
        setNewTimerHours(0);
        setNewTimerMinutes(5);
        setNewTimerSeconds(0);
    };

    const startStopTimer = (id: string) => {
        setTimers(prevTimers =>
            prevTimers.map(timer => {
                if (timer.id === id) {
                    if (timer.isRunning) {
                        if (timer.intervalId) clearInterval(timer.intervalId);
                        return { ...timer, isRunning: false, intervalId: undefined };
                    } else {
                        if (timer.remainingTime <= 0) return timer; // Don't start if already finished
                        const intervalId = window.setInterval(() => { // Added window.
                            setTimers(currentTimers =>
                                currentTimers.map(t => {
                                    if (t.id === id && t.isRunning && t.remainingTime > 0) { // check isRunning here
                                        const newTime = t.remainingTime - 1;
                                        if (newTime <= 0) { // Check for <= 0 to handle potential race conditions or direct set to 0
                                            if (t.intervalId) clearInterval(t.intervalId);
                                            // Optional: Add notification
                                            try {
                                                const audio = new Audio('https://interactive-examples.mdn.mozilla.net/media/cc0-audio/t-rex-roar.mp3');
                                                audio.play().catch(e => console.warn("Timer end audio play failed:", e));
                                            } catch (e) { console.warn("Failed to play timer end sound:", e); }
                                            console.log(`${t.name} finished!`);
                                            return { ...t, remainingTime: 0, isRunning: false, intervalId: undefined };
                                        }
                                        return { ...t, remainingTime: newTime };
                                    }
                                    return t;
                                })
                            );
                        }, 1000);
                        return { ...timer, isRunning: true, intervalId };
                    }
                }
                return timer;
            })
        );
    };

    const resetTimer = (id: string) => {
        setTimers(prevTimers =>
            prevTimers.map(timer => {
                if (timer.id === id) {
                    if (timer.intervalId) clearInterval(timer.intervalId);
                    return { ...timer, remainingTime: timer.initialDuration, isRunning: false, intervalId: undefined };
                }
                return timer;
            })
        );
    };
    
    const removeTimer = (id: string) => {
        setTimers(prevTimers => prevTimers.filter(timer => {
            if (timer.id === id) {
                if (timer.intervalId) clearInterval(timer.intervalId);
            }
            return timer.id !== id;
        }));
    };

    useEffect(() => {
        // Cleanup intervals on component unmount
        return () => {
            timers.forEach(timer => {
                if (timer.intervalId) clearInterval(timer.intervalId);
            });
        };
    }, [timers]);


    return (
        <>
            <h2 className="feature-title">Timers</h2>
            <div className="input-group">
                <label htmlFor="timerName">Timer Name (Optional)</label>
                <input type="text" id="timerName" value={newTimerName} onChange={e => setNewTimerName(e.target.value)} placeholder="E.g., Workout"/>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1rem', flexWrap: 'wrap' }}>
                <div className="input-group" style={{ flex: '1 1 100px', marginRight: '0.5rem' }}>
                    <label htmlFor="timerHours">Hours</label>
                    <input type="number" id="timerHours" value={newTimerHours} onChange={e => setNewTimerHours(Math.max(0, parseInt(e.target.value) || 0))} min="0" />
                </div>
                <div className="input-group" style={{ flex: '1 1 100px', margin: '0 0.5rem' }}>
                    <label htmlFor="timerMinutes">Minutes</label>
                    <input type="number" id="timerMinutes" value={newTimerMinutes} onChange={e => setNewTimerMinutes(Math.max(0, parseInt(e.target.value) || 0))} min="0" max="59" />
                </div>
                <div className="input-group" style={{ flex: '1 1 100px', marginLeft: '0.5rem' }}>
                    <label htmlFor="timerSeconds">Seconds</label>
                    <input type="number" id="timerSeconds" value={newTimerSeconds} onChange={e => setNewTimerSeconds(Math.max(0, parseInt(e.target.value) || 0))} min="0" max="59" />
                </div>
            </div>
            <div className="controls" style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
                <button onClick={addTimer}>Add Timer</button>
            </div>

            <div className="timers-list-container">
                {timers.length === 0 && <p style={{textAlign: 'center', opacity: 0.7}}>No active timers. Add one above!</p>}
                {timers.map(timer => (
                    <div key={timer.id} className="timer-instance">
                        <h3>{timer.name}</h3>
                        <div className="timer-display secondary-timer-display" aria-live="polite" aria-atomic="true">
                            {formatTimerTime(timer.remainingTime)}
                        </div>
                        <div className="controls">
                            <button onClick={() => startStopTimer(timer.id)} disabled={timer.remainingTime === 0 && !timer.isRunning}>
                                {timer.isRunning ? 'Pause' : (timer.remainingTime === 0 ? 'Finished' : 'Start')}
                            </button>
                            <button onClick={() => resetTimer(timer.id)} className="secondary">Reset</button>
                            <button onClick={() => removeTimer(timer.id)} className="danger">Remove</button>
                        </div>
                    </div>
                ))}
            </div>
        </>
    );
};

// --- Time Blocks ---
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const HOURS = Array.from({ length: 17 }, (_, i) => i + 7); // 7 AM to 11 PM (23:00)

const TimeBlocksView: React.FC = () => {
    const [tasks, setTasks] = useState<TaskBlock[]>(() => {
        const savedTasks = localStorage.getItem('timeBlocks');
        return savedTasks ? JSON.parse(savedTasks) : [];
    });
    const [showModal, setShowModal] = useState(false);
    const [currentSlot, setCurrentSlot] = useState<{ day: string; hour: number } | null>(null);
    const [editingTask, setEditingTask] = useState<TaskBlock | null>(null);

    const [taskName, setTaskName] = useState('');
    const [taskColor, setTaskColor] = useState('#b08d57'); // Default gold accent
    const [startTime, setStartTime] = useState(0);
    const [endTime, setEndTime] = useState(0);


    useEffect(() => {
        localStorage.setItem('timeBlocks', JSON.stringify(tasks));
    }, [tasks]);

    const handleSlotClick = (day: string, hour: number) => {
        const existingTask = tasks.find(t => t.day === day && hour >= t.startTime && hour < t.endTime);
        if (existingTask) {
            setEditingTask(existingTask);
            setTaskName(existingTask.taskName);
            setTaskColor(existingTask.color);
            setStartTime(existingTask.startTime);
            setEndTime(existingTask.endTime);
        } else {
            setEditingTask(null);
            setTaskName('');
            setTaskColor('#b08d57'); // Default to accent color
            setStartTime(hour);
            setEndTime(hour + 1);
        }
        setCurrentSlot({ day, hour }); 
        setShowModal(true);
    };

    const closeModal = () => {
        setShowModal(false);
        setCurrentSlot(null);
        setEditingTask(null);
        setTaskName('');
        setStartTime(0);
        setEndTime(0);
        setTaskColor('#b08d57'); // Reset color on close
    };

    const handleSaveTask = () => {
        if (!taskName.trim()) {
            alert("Task name cannot be empty.");
            return;
        }
        
        const taskDay = editingTask ? editingTask.day : (currentSlot ? currentSlot.day : ""); 
        if(!taskDay) {
            console.error("Error: Task day is not defined.");
            return;
        }

        if (endTime <= startTime) {
            alert("End time must be after start time.");
            return;
        }
         if (startTime < HOURS[0] || endTime > HOURS[HOURS.length -1] + 1 || startTime >= endTime ) {
            alert(`Please select a valid time range within ${HOURS[0]}:00 and ${HOURS[HOURS.length -1] + 1}:00.`);
            return;
        }

        const overlaps = tasks.some(task =>
            task.id !== editingTask?.id &&
            task.day === taskDay &&
            (
                (startTime >= task.startTime && startTime < task.endTime) || 
                (endTime > task.startTime && endTime <= task.endTime) || 
                (startTime <= task.startTime && endTime >= task.endTime)    
            )
        );

        if (overlaps) {
            alert("Task overlaps with an existing task. Please adjust times.");
            return;
        }

        if (editingTask) {
            setTasks(tasks.map(t => t.id === editingTask.id ? { ...editingTask, taskName, color: taskColor, startTime, endTime, day: taskDay } : t));
        } else if (currentSlot) { 
            const newTask: TaskBlock = {
                id: crypto.randomUUID(),
                day: currentSlot.day, 
                startTime: startTime,
                endTime: endTime,
                taskName,
                color: taskColor,
            };
            setTasks([...tasks, newTask]);
        }
        closeModal();
    };
    
    const handleDeleteTask = () => {
        if (editingTask) {
            setTasks(tasks.filter(t => t.id !== editingTask.id));
            closeModal();
        }
    };

    const renderTaskBlock = (task: TaskBlock) => { 
        const duration = task.endTime - task.startTime;
        const gridRowStartOffset = task.startTime - HOURS[0] +1; 

        return (
            <div
                className="task-block"
                style={{
                    backgroundColor: task.color,
                    gridRowStart: gridRowStartOffset, 
                    gridRowEnd: `span ${duration}`,
                    padding: '4px',
                    margin: '1px 0', 
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    cursor: 'pointer',
                    position: 'relative', 
                    zIndex: 10,
                    color: '#fff', // Assuming dark task block colors will be chosen or text contrast is handled
                    lineHeight: '1.2',
                    fontSize: duration > 1 ? '0.8rem' : '0.7rem' // Smaller text for shorter blocks
                }}
                title={`${task.taskName} (${task.startTime}:00 - ${task.endTime}:00)`}
                onClick={(e) => { e.stopPropagation(); handleSlotClick(task.day, task.startTime);}} 
                aria-label={`Task: ${task.taskName}, from ${task.startTime}:00 to ${task.endTime}:00 on ${task.day}. Click to edit.`}
            >
                {task.taskName}
            </div>
        );
    };


    return (
        <>
            <h2 className="feature-title">Time Blocks</h2>
            <div className="time-block-grid" style={{ gridTemplateRows: `repeat(${HOURS.length}, minmax(50px, auto))` }} role="grid" aria-labelledby="time-block-title">
                <div className="time-block-header sticky-col" role="columnheader">Time</div>
                {DAYS.map(day => <div key={day} className="time-block-header sticky-row" role="columnheader">{day}</div>)}

                {HOURS.map(hour => (
                    <React.Fragment key={`row-${hour}`}>
                        <div className="time-label sticky-col" role="rowheader">{hour}:00</div>
                        {DAYS.map(day => {
                             const taskStartingInSlot = tasks.find(t => t.day === day && t.startTime === hour);
                            return (
                                <div
                                    key={`${day}-${hour}`}
                                    className="time-slot"
                                    onClick={() => handleSlotClick(day, hour)}
                                    role="gridcell"
                                    tabIndex={0}
                                    aria-label={`Slot for ${day} at ${hour}:00. ${taskStartingInSlot ? `Task: ${taskStartingInSlot.taskName}` : 'Click to add task.'}`}
                                >
                                   {taskStartingInSlot && renderTaskBlock(taskStartingInSlot)}
                                </div>
                            );
                        })}
                    </React.Fragment>
                ))}
            </div>

            {showModal && (
                <div className="modal" style={{ display: 'flex' }} role="dialog" aria-modal="true" aria-labelledby="task-modal-title">
                    <div className="modal-content">
                        <div className="modal-header">
                            <h2 id="task-modal-title">{editingTask ? 'Edit Task' : 'Add Task'} ({currentSlot?.day}, {editingTask ? editingTask.startTime : currentSlot?.hour}:00)</h2>
                            <button onClick={closeModal} className="close-button" aria-label="Close modal">&times;</button>
                        </div>
                        <div className="input-group">
                            <label htmlFor="taskNameModal">Task Name</label>
                            <input type="text" id="taskNameModal" value={taskName} onChange={e => setTaskName(e.target.value)} required />
                        </div>
                        <div className="input-group">
                            <label htmlFor="taskColorModal">Color</label>
                            <input type="color" id="taskColorModal" value={taskColor} onChange={e => setTaskColor(e.target.value)} style={{height: '40px', width: '100%'}}/>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1rem', flexWrap: 'wrap' }}>
                            <div className="input-group" style={{ flex: '1 1 120px', marginRight: '0.5rem' }}>
                                <label htmlFor="startTimeModal">Start Time</label>
                                <select id="startTimeModal" value={startTime} onChange={e => setStartTime(parseInt(e.target.value))}>
                                    {HOURS.map(h => <option key={`start-${h}`} value={h}>{h}:00</option>)}
                                </select>
                            </div>
                            <div className="input-group" style={{ flex: '1 1 120px', marginLeft: '0.5rem' }}>
                                <label htmlFor="endTimeModal">End Time</label>
                                <select id="endTimeModal" value={endTime} onChange={e => setEndTime(parseInt(e.target.value))}>
                                    {/* Create options up to one hour beyond the last hour slot */}
                                    {HOURS.map(h => <option key={`end-${h}`} value={h + 1}>{h + 1}:00</option>)}
                                     {/* Ensure the last possible end time is available, e.g. if HOURS ends at 23, allow 24:00 (midnight) */}
                                    {!HOURS.includes(HOURS[HOURS.length-1]+1) &&
                                      <option value={HOURS[HOURS.length-1] + 1}>{HOURS[HOURS.length-1] + 1}:00</option>
                                    }
                                </select>
                            </div>
                        </div>
                        <div className="controls" style={{ display: 'flex', justifyContent: editingTask ? 'space-between' : 'flex-end', marginTop: '1rem' }}>
                            {editingTask && <button onClick={handleDeleteTask} className="danger">Delete</button>}
                            <button onClick={handleSaveTask}>{editingTask ? 'Save Changes' : 'Add Task'}</button>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
};


// --- Deep Focus (Pomodoro-like) ---
type FocusMode = "work" | "shortBreak" | "longBreak";

interface DeepFocusViewProps {
    addCompletedMinutes: (minutes: number) => void;
}

const DeepFocusView: React.FC<DeepFocusViewProps> = ({ addCompletedMinutes }) => {
    const [workDuration, setWorkDuration] = useState(25); 
    const [shortBreakDuration, setShortBreakDuration] = useState(5);
    const [longBreakDuration, setLongBreakDuration] = useState(15);
    const [sessionsBeforeLongBreak, setSessionsBeforeLongBreak] = useState(4);
    const [allowBreakSkipping, setAllowBreakSkipping] = useState(true); // New state for toggle

    const [currentTime, setCurrentTime] = useState(workDuration * 60); 
    const [isActive, setIsActive] = useState(false);
    const [currentMode, setCurrentMode] = useState<FocusMode>("work");
    const [sessionCount, setSessionCount] = useState(0);

    const timerIntervalRef = useRef<number | null>(null); // Changed from NodeJS.Timeout
    const audioRef = useRef<HTMLAudioElement | null>(null); 

    useEffect(() => {
        if (!audioRef.current) {
            audioRef.current = new Audio('https://interactive-examples.mdn.mozilla.net/media/cc0-audio/t-rex-roar.mp3'); 
        }
    }, []);

    const playSound = useCallback(() => {
        if (audioRef.current) {
            audioRef.current.currentTime = 0;
            audioRef.current.play().catch(error => console.warn("Audio play failed:", error));
        }
    },[]);

    useEffect(() => {
        if (isActive && currentTime > 0) {
            timerIntervalRef.current = window.setInterval(() => { // Added window.
                setCurrentTime(prev => prev - 1);
            }, 1000);
        } else if (currentTime === 0 && isActive) {
            playSound();
            if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);

            let nextMode: FocusMode = "work";
            let nextTime = workDuration * 60;
            let newSessionCount = sessionCount;

            if (currentMode === "work") {
                addCompletedMinutes(workDuration); 
                newSessionCount = sessionCount + 1;
                setSessionCount(newSessionCount);
                if (newSessionCount > 0 && newSessionCount % sessionsBeforeLongBreak === 0) {
                    nextMode = "longBreak";
                    nextTime = longBreakDuration * 60;
                } else {
                    nextMode = "shortBreak";
                    nextTime = shortBreakDuration * 60;
                }
            } else { 
                nextMode = "work";
                nextTime = workDuration * 60;
            }
            setCurrentMode(nextMode);
            setCurrentTime(nextTime);
            setIsActive(false); 
        }
        
        return () => { 
            if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
        };
    }, [isActive, currentTime, currentMode, workDuration, shortBreakDuration, longBreakDuration, sessionsBeforeLongBreak, sessionCount, playSound, addCompletedMinutes]);
    
     useEffect(() => {
        if (!isActive) {
            if (currentMode === "work") setCurrentTime(workDuration * 60);
            else if (currentMode === "shortBreak") setCurrentTime(shortBreakDuration * 60);
            else if (currentMode === "longBreak") setCurrentTime(longBreakDuration * 60);
        }
    }, [workDuration, shortBreakDuration, longBreakDuration, currentMode, isActive]);


    const handleStartPause = () => {
        if (currentTime === 0 && !isActive) { 
             if (currentMode === "work") setCurrentTime(workDuration * 60);
             else if (currentMode === "shortBreak") setCurrentTime(shortBreakDuration * 60);
             else if (currentMode === "longBreak") setCurrentTime(longBreakDuration * 60);
        }
        setIsActive(!isActive);
    };
    
    const resetTimerAndSessionCount = (newMode: FocusMode = "work") => {
        if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
        setIsActive(false);
        setCurrentMode(newMode);
        if (newMode === "work") setCurrentTime(workDuration * 60);
        else if (newMode === "shortBreak") setCurrentTime(shortBreakDuration * 60);
        else setCurrentTime(longBreakDuration * 60);
        setSessionCount(0); 
    };
    
    const skipToNext = () => {
        if (!allowBreakSkipping && (currentMode === "shortBreak" || currentMode === "longBreak")) {
            return; // Don't skip if break skipping is disallowed
        }

        if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
        playSound(); 
        
        let nextMode: FocusMode = "work";
        let nextTime = workDuration * 60;
        let newSessionCount = sessionCount;

        if (currentMode === "work") {
            newSessionCount = sessionCount + 1; 
            setSessionCount(newSessionCount); 
            if (newSessionCount > 0 && newSessionCount % sessionsBeforeLongBreak === 0) {
                nextMode = "longBreak";
                nextTime = longBreakDuration * 60;
            } else {
                nextMode = "shortBreak";
                nextTime = shortBreakDuration * 60;
            }
        } else { 
            nextMode = "work";
            nextTime = workDuration * 60;
        }
        setCurrentMode(nextMode);
        setCurrentTime(nextTime);
        setIsActive(false); 
    };


    const formatFocusTime = (seconds: number) => {
        const m = Math.floor(seconds / 60);
        const s = seconds % 60;
        return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    };

    const isBreakMode = currentMode === "shortBreak" || currentMode === "longBreak";
    const skipButtonDisabled = !allowBreakSkipping && isBreakMode;

    return (
        <>
            <h2 className="feature-title">Deep Focus Session</h2>
            <div className="focus-status" aria-live="polite">
                Current Mode: {currentMode === "work" ? "Work" : (currentMode === "shortBreak" ? "Short Break" : "Long Break")}
            </div>
            <div className="timer-display" aria-live="polite" aria-atomic="true">
                {formatFocusTime(currentTime)}
            </div>
            <div className="controls" style={{ textAlign: 'center' }}>
                <button onClick={handleStartPause} aria-label={isActive ? "Pause session" : "Start session"}>
                    {isActive ? 'Pause' : (currentTime === 0 ? 'Restart' : 'Start')}
                </button>
                 <button 
                    onClick={skipToNext} 
                    className="secondary" 
                    aria-label="Skip to next session or break"
                    disabled={skipButtonDisabled}
                    title={skipButtonDisabled ? "Break skipping is disabled in settings" : undefined}
                 >
                    Skip
                </button>
                <button onClick={() => resetTimerAndSessionCount("work")} className="danger" aria-label="Reset focus session and count to Work mode">
                    Reset All
                </button>
            </div>
             <div className="sessions-count" aria-live="polite">
                Completed Work Sessions: {sessionCount}
            </div>

            <h3 className="config-title">Configuration</h3>
            <div className="deep-focus-config">
                <div className="input-group">
                    <label htmlFor="workDur">Work (min)</label>
                    <input type="number" id="workDur" value={workDuration} onChange={e => setWorkDuration(Math.max(1, parseInt(e.target.value) || 1))} min="1" disabled={isActive}/>
                </div>
                <div className="input-group">
                    <label htmlFor="shortBreakDur">Short Break (min)</label>
                    <input type="number" id="shortBreakDur" value={shortBreakDuration} onChange={e => setShortBreakDuration(Math.max(1, parseInt(e.target.value) || 1))} min="1" disabled={isActive}/>
                </div>
                <div className="input-group">
                    <label htmlFor="longBreakDur">Long Break (min)</label>
                    <input type="number" id="longBreakDur" value={longBreakDuration} onChange={e => setLongBreakDuration(Math.max(1, parseInt(e.target.value) || 1))} min="1" disabled={isActive}/>
                </div>
                <div className="input-group">
                    <label htmlFor="sessionsToLong">Sessions for Long Break</label>
                    <input type="number" id="sessionsToLong" value={sessionsBeforeLongBreak} onChange={e => setSessionsBeforeLongBreak(Math.max(1, parseInt(e.target.value) || 1))} min="1" disabled={isActive}/>
                </div>
                 <div className="input-group toggle-group">
                    <label htmlFor="allowBreakSkipping">Allow Skipping Breaks</label>
                    <input 
                        type="checkbox" 
                        id="allowBreakSkipping" 
                        checked={allowBreakSkipping} 
                        onChange={e => setAllowBreakSkipping(e.target.checked)} 
                        disabled={isActive}
                        className="toggle-switch"
                    />
                </div>
            </div>
        </>
    );
};


const container = document.getElementById('root');
if (container) {
    const root = createRoot(container);
    root.render(<App />);
}
