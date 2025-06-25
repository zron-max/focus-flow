
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createRoot } from 'react-dom/client';
import useLocalStorage from './hooks/useLocalStorage';

type Feature = "TimeBlocks" | "Timers" | "Stopwatch" | "DeepFocus" | "WorldClock";

export type ClockFormat = '12h' | '24h';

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
    intervalId?: number;
}

interface TaskBlock {
    id: string;
    day: string; 
    startTime: number; 
    endTime: number; 
    taskName: string;
    color: string;
}

const getDateString = (date: Date): string => {
    return date.toISOString().split('T')[0];
};

export const formatHourForTimeBlocks = (hour: number, clockFormat: ClockFormat, includeMinutes: boolean = true, includeAmPmSuffix: boolean = true): string => {
    const minutesStr = includeMinutes ? ":00" : "";
    if (clockFormat === '24h') {
        return `${String(hour).padStart(2, '0')}${minutesStr}`;
    } else {
        let displayHour;
        let ampm = "";

        if (hour === 0 || hour === 24) { 
            displayHour = 12;
            ampm = " AM";
        } else if (hour === 12) { 
            displayHour = 12;
            ampm = " PM";
        } else if (hour < 12) { 
            displayHour = hour;
            ampm = " AM";
        } else { 
            displayHour = hour - 12;
            ampm = " PM";
        }
        
        const hourString = (displayHour < 10 && includeMinutes) ? String(displayHour) : String(displayHour); // Avoid leading zero for 12h if not showing minutes for simplicity, or keep if showing minutes

        return `${hourString}${minutesStr}${includeAmPmSuffix ? ampm : ''}`;
    }
};


const App: React.FC = () => {
    const [activeTab, setActiveTab] = useState<Feature>("Stopwatch");
    const [clockFormat, setClockFormat] = useLocalStorage<ClockFormat>('clockFormat', '24h');

    const [dailyGoalHours, setDailyGoalHours] = useLocalStorage<number>('dailyGoalHours', 1);
    const [progressData, setProgressData] = useLocalStorage<{ [date: string]: number }>('progressData', {});
    const [currentStreak, setCurrentStreak] = useLocalStorage<number>('currentStreak', 0);
    
    const [showGoalModal, setShowGoalModal] = useState(false);
    const [newGoalInput, setNewGoalInput] = useState<string>(dailyGoalHours.toString());

    const todayString = getDateString(new Date());

    const completedMinutesToday = progressData[todayString] || 0;
    const completedMinutesYesterday = getDateString(new Date(Date.now() - 86400000)) in progressData ? progressData[getDateString(new Date(Date.now() - 86400000))] : 0;


    useEffect(() => {
        let processedProgressData = { ...progressData };
        let progressDataWasMutated = false;

        if (processedProgressData[todayString] === undefined) {
            processedProgressData[todayString] = 0;
            progressDataWasMutated = true;
        }

        let calculatedStreak = 0;
        let dateToScan = new Date();
        while (true) {
            const dateStr = getDateString(dateToScan);
            const dayProgress = processedProgressData[dateStr] || 0;
            if (dayProgress >= dailyGoalHours * 60) {
                calculatedStreak++;
                dateToScan.setDate(dateToScan.getDate() - 1);
            } else {
                break;
            }
        }

        if (progressDataWasMutated) {
            setProgressData(processedProgressData);
        }
        
        if (currentStreak !== calculatedStreak) {
            setCurrentStreak(calculatedStreak);
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [dailyGoalHours, todayString]); 

    const addCompletedMinutes = useCallback((minutes: number) => {
        if (minutes <= 0) return; // Don't add if no time or negative time
        setProgressData(prevData => {
            const currentTodayMinutes = prevData[todayString] || 0;
            const newTotalTodayMinutes = currentTodayMinutes + minutes;
            const updatedData = { ...prevData, [todayString]: newTotalTodayMinutes };

            let recalculatedStreak = 0;
            let dateToCheck = new Date(); 

            while (true) {
                const dateStr = getDateString(dateToCheck);
                const progressForDay = (dateStr === todayString) ? newTotalTodayMinutes : (updatedData[dateStr] || 0);

                if (progressForDay >= dailyGoalHours * 60) {
                    recalculatedStreak++;
                    dateToCheck.setDate(dateToCheck.getDate() - 1); 
                } else {
                    break; 
                }
            }
            setCurrentStreak(recalculatedStreak);
            return updatedData;
        });
    }, [todayString, dailyGoalHours, setProgressData, setCurrentStreak]);


    const handleSetDailyGoal = () => {
        const newGoal = parseFloat(newGoalInput);
        if (!isNaN(newGoal) && newGoal > 0) {
            setDailyGoalHours(newGoal);
            setProgressData(currentProgressDataSnapshot => {
                 let calculatedStreak = 0;
                 let checkDate = new Date();
                 while (true) {
                     const checkDateStr = getDateString(checkDate);
                     const dayProgress = currentProgressDataSnapshot[checkDateStr] || 0;
                     if (dayProgress >= newGoal * 60) { 
                         calculatedStreak++;
                         checkDate.setDate(checkDate.getDate() - 1);
                     } else {
                         break;
                     }
                 }
                 setCurrentStreak(calculatedStreak); 
                 return currentProgressDataSnapshot; 
            });
            setShowGoalModal(false);
        } else {
            alert("Please enter a valid positive number for the goal.");
        }
    };


    const renderFeature = () => {
        switch (activeTab) {
            case "TimeBlocks":
                return <TimeBlocksView clockFormat={clockFormat} setClockFormat={setClockFormat} />;
            case "Timers":
                return <TimersView />;
            case "Stopwatch":
                return <StopwatchView />;
            case "DeepFocus":
                return <DeepFocusView addCompletedMinutes={addCompletedMinutes} />;
            case "WorldClock":
                return <WorldClockView clockFormat={clockFormat} />;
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
                    {(["TimeBlocks", "Timers", "Stopwatch", "DeepFocus", "WorldClock"] as Feature[]).map((tab) => (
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


const StopwatchView: React.FC = () => {
    const [time, setTime] = useState(0); 
    const [isRunning, setIsRunning] = useState(false);
    const [laps, setLaps] = useState<Lap[]>([]);
    const timerRef = useRef<number | null>(null); 
    const lapIdCounterRef = useRef(0);

    useEffect(() => {
        if (isRunning) {
            timerRef.current = window.setInterval(() => { 
                setTime(prevTime => prevTime + 10); 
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
        if (!isRunning && time === 0) return; 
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

const TimersView: React.FC = () => {
    const [timers, setTimers] = useLocalStorage<TimerInstance[]>('customTimers', []);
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
                        if (timer.remainingTime <= 0) return timer; 
                        const intervalId = window.setInterval(() => { 
                            setTimers(currentTimers => 
                                currentTimers.map(t => {
                                    if (t.id === id && t.isRunning && t.remainingTime > 0) {
                                        const newTime = t.remainingTime - 1;
                                        if (newTime <= 0) { 
                                            if (t.intervalId) clearInterval(t.intervalId);
                                            try {
                                                const audio = new Audio('https://cdn.jsdelivr.net/gh/pixelbrackets/gourmet@1.0.16/src/sounds/pop.mp3');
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
        return () => {
            timers.forEach(timer => {
                if (timer.intervalId) {
                    clearInterval(timer.intervalId);
                }
            });
        };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []); 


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

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const HOURS = Array.from({ length: 17 }, (_, i) => i + 7); // 7 AM (7) to 11 PM (23)

interface TimeBlocksViewProps {
    clockFormat: ClockFormat;
    setClockFormat: React.Dispatch<React.SetStateAction<ClockFormat>>;
}

const TimeBlocksView: React.FC<TimeBlocksViewProps> = ({ clockFormat, setClockFormat }) => {
    const [tasks, setTasks] = useLocalStorage<TaskBlock[]>('timeBlocks', []);
    const [showModal, setShowModal] = useState(false);
    const [currentSlot, setCurrentSlot] = useState<{ day: string; hour: number } | null>(null);
    const [editingTask, setEditingTask] = useState<TaskBlock | null>(null);

    const [taskName, setTaskName] = useState('');
    const [taskColor, setTaskColor] = useState('#b08d57'); 
    const [startTime, setStartTime] = useState(0);
    const [endTime, setEndTime] = useState(0);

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
            setTaskColor('#b08d57'); 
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
        setTaskColor('#b08d57');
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
        
         if (startTime < HOURS[0] || endTime > HOURS[HOURS.length -1] + 1 || startTime >= endTime || startTime > HOURS[HOURS.length-1] ) {
            alert(`Please select a valid time range within ${formatHourForTimeBlocks(HOURS[0], clockFormat)} and ${formatHourForTimeBlocks(HOURS[HOURS.length -1] + 1, clockFormat)}.`);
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
        const gridRowStartOffset = task.startTime - HOURS[0] + 1; 

        return (
            <div
                className="task-block"
                style={{
                    backgroundColor: task.color,
                    gridRowStart: gridRowStartOffset, 
                    gridRowEnd: `span ${duration}`,
                }}
                title={`${task.taskName} (${formatHourForTimeBlocks(task.startTime, clockFormat, true, true)} - ${formatHourForTimeBlocks(task.endTime, clockFormat, true, true)})`}
                onClick={(e) => { e.stopPropagation(); handleSlotClick(task.day, task.startTime);}} 
                aria-label={`Task: ${task.taskName}, from ${formatHourForTimeBlocks(task.startTime, clockFormat, true, true)} to ${formatHourForTimeBlocks(task.endTime, clockFormat, true, true)} on ${task.day}. Click to edit.`}
            >
                {task.taskName}
            </div>
        );
    };

    const handleClockFormatToggle = () => {
        setClockFormat(prev => prev === '12h' ? '24h' : '12h');
    };

    const modalTitleTime = editingTask ? editingTask.startTime : (currentSlot ? currentSlot.hour : 0);


    return (
        <>
            <div className="feature-header-controls">
                <h2 className="feature-title">Time Blocks</h2>
                <div className="toggle-switch-container">
                    <span id="clock-format-label" className="toggle-label">Format:</span>
                    <button 
                        onClick={handleClockFormatToggle} 
                        className={`clock-format-toggle ${clockFormat === '12h' ? 'active-12h' : 'active-24h'}`}
                        role="switch"
                        aria-checked={clockFormat === '12h'}
                        aria-labelledby="clock-format-label"
                    >
                        <span className={`format-option ${clockFormat === '12h' ? 'selected' : ''}`}>12h</span>
                        <span className={`format-option ${clockFormat === '24h' ? 'selected' : ''}`}>24h</span>
                    </button>
                </div>
            </div>

            <div className="time-block-grid" style={{ gridTemplateRows: `repeat(${HOURS.length}, minmax(50px, auto))` }} role="grid" aria-labelledby="time-block-title">
                <div className="time-block-header sticky-col" role="columnheader">Time</div>
                {DAYS.map(day => <div key={day} className="time-block-header sticky-row" role="columnheader">{day}</div>)}

                {HOURS.map(hour => (
                    <React.Fragment key={`row-${hour}`}>
                        <div className="time-label sticky-col" role="rowheader">{formatHourForTimeBlocks(hour, clockFormat)}</div>
                        {DAYS.map(day => {
                             const taskStartingInSlot = tasks.find(t => t.day === day && t.startTime === hour);
                            return (
                                <div
                                    key={`${day}-${hour}`}
                                    className="time-slot"
                                    onClick={() => handleSlotClick(day, hour)}
                                    role="gridcell"
                                    tabIndex={0}
                                    aria-label={`Slot for ${day} at ${formatHourForTimeBlocks(hour, clockFormat)}. ${taskStartingInSlot ? `Task: ${taskStartingInSlot.taskName}` : 'Click to add task.'}`}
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
                            <h2 id="task-modal-title">{editingTask ? 'Edit Task' : 'Add Task'} ({currentSlot?.day}, {formatHourForTimeBlocks(modalTitleTime, clockFormat)})</h2>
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
                                    {HOURS.map(h => <option key={`start-${h}`} value={h}>{formatHourForTimeBlocks(h, clockFormat)}</option>)}
                                </select>
                            </div>
                            <div className="input-group" style={{ flex: '1 1 120px', marginLeft: '0.5rem' }}>
                                <label htmlFor="endTimeModal">End Time</label>
                                <select id="endTimeModal" value={endTime} onChange={e => setEndTime(parseInt(e.target.value))}>
                                    {[...HOURS, HOURS[HOURS.length-1]+1].filter(h => h <= 24).map(h_val => {
                                        const h = h_val > HOURS[HOURS.length-1]+1 ? HOURS[HOURS.length-1]+1 : h_val; // cap at 24
                                        // Ensure unique keys if h can be duplicated after capping (though it shouldn't with this logic)
                                        return <option key={`end-${h_val}`} value={h_val}>{formatHourForTimeBlocks(h_val, clockFormat)}</option>
                                    })}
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


type FocusMode = "work" | "shortBreak" | "longBreak";
interface DeepFocusConfig {
    workDuration: number;
    shortBreakDuration: number;
    longBreakDuration: number;
    sessionsBeforeLongBreak: number;
    allowBreakSkipping: boolean;
}
interface DeepFocusViewProps {
    addCompletedMinutes: (minutes: number) => void;
}

const DeepFocusView: React.FC<DeepFocusViewProps> = ({ addCompletedMinutes }) => {
    const [config, setConfig] = useLocalStorage<DeepFocusConfig>('deepFocusConfig', {
        workDuration: 25,
        shortBreakDuration: 5,
        longBreakDuration: 15,
        sessionsBeforeLongBreak: 4,
        allowBreakSkipping: true,
    });
    
    const { workDuration, shortBreakDuration, longBreakDuration, sessionsBeforeLongBreak, allowBreakSkipping } = config;

    const [currentTime, setCurrentTime] = useState(workDuration * 60); 
    const [isActive, setIsActive] = useState(false);
    const [currentMode, setCurrentMode] = useState<FocusMode>("work");
    const [sessionCount, setSessionCount] = useLocalStorage<number>('deepFocusSessionCount', 0);

    const timerIntervalRef = useRef<number | null>(null);
    const audioRef = useRef<HTMLAudioElement | null>(null); 

    useEffect(() => {
        if (!audioRef.current) {
            audioRef.current = new Audio('https://cdn.jsdelivr.net/gh/pixelbrackets/gourmet@1.0.16/src/sounds/pop.mp3'); 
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
            timerIntervalRef.current = window.setInterval(() => {
                setCurrentTime(prev => prev - 1);
            }, 1000);
        } else if (currentTime === 0 && isActive) {
            playSound();
            if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
            setIsActive(false); 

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
        }
        
        return () => { 
            if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
        };
    }, [isActive, currentTime, currentMode, workDuration, shortBreakDuration, longBreakDuration, sessionsBeforeLongBreak, sessionCount, playSound, addCompletedMinutes, setSessionCount, config]); // Added config
    
     useEffect(() => {
        // Reset timer to current mode's duration when config changes or mode changes while not active
        if (!isActive) { 
            if (currentMode === "work") setCurrentTime(config.workDuration * 60);
            else if (currentMode === "shortBreak") setCurrentTime(config.shortBreakDuration * 60);
            else if (currentMode === "longBreak") setCurrentTime(config.longBreakDuration * 60);
        }
    }, [config.workDuration, config.shortBreakDuration, config.longBreakDuration, currentMode, isActive, config]);


    const handleStartPause = () => {
        if (currentTime === 0 && !isActive) { 
             if (currentMode === "work") setCurrentTime(config.workDuration * 60);
             else if (currentMode === "shortBreak") setCurrentTime(config.shortBreakDuration * 60);
             else if (currentMode === "longBreak") setCurrentTime(config.longBreakDuration * 60);
        }
        setIsActive(!isActive);
    };
    
    const resetTimerAndSessionCount = (newMode: FocusMode = "work") => {
        if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
        
        if (currentMode === "work" && currentTime < config.workDuration * 60) {
            const elapsedSeconds = (config.workDuration * 60) - currentTime;
            const elapsedMinutes = Math.floor(elapsedSeconds / 60);
            if (elapsedMinutes > 0) {
                 addCompletedMinutes(elapsedMinutes);
            }
        }

        setIsActive(false);
        setCurrentMode(newMode);
        if (newMode === "work") setCurrentTime(config.workDuration * 60);
        else if (newMode === "shortBreak") setCurrentTime(config.shortBreakDuration * 60);
        else setCurrentTime(config.longBreakDuration * 60);
        setSessionCount(0); 
    };
    
    const skipToNext = () => {
        if (!config.allowBreakSkipping && (currentMode === "shortBreak" || currentMode === "longBreak")) {
            return;
        }

        if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
        playSound(); 
        setIsActive(false);
        
        let nextMode: FocusMode = "work";
        let nextTime = config.workDuration * 60;
        let newSessionCount = sessionCount;

        if (currentMode === "work") {
            const elapsedSeconds = (config.workDuration * 60) - currentTime;
            const elapsedMinutes = Math.floor(elapsedSeconds / 60);
             if (elapsedMinutes > 0) { // Log time if some work was done
                addCompletedMinutes(elapsedMinutes);
            }
            newSessionCount = sessionCount + 1; 
            setSessionCount(newSessionCount); 

            if (newSessionCount > 0 && newSessionCount % config.sessionsBeforeLongBreak === 0) {
                nextMode = "longBreak";
                nextTime = config.longBreakDuration * 60;
            } else {
                nextMode = "shortBreak";
                nextTime = config.shortBreakDuration * 60;
            }
        } else { 
            nextMode = "work";
            nextTime = config.workDuration * 60;
        }
        setCurrentMode(nextMode);
        setCurrentTime(nextTime);
    };


    const formatFocusTime = (seconds: number) => {
        const m = Math.floor(seconds / 60);
        const s = seconds % 60;
        return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    };

    const isBreakMode = currentMode === "shortBreak" || currentMode === "longBreak";
    const skipButtonDisabled = !config.allowBreakSkipping && isBreakMode;

    const handleConfigChange = <K extends keyof DeepFocusConfig>(key: K, value: DeepFocusConfig[K]) => {
        setConfig(prevConfig => ({ ...prevConfig, [key]: value }));
    };

    const initialDurationForMode = 
        currentMode === "work" ? config.workDuration * 60 :
        currentMode === "shortBreak" ? config.shortBreakDuration * 60 :
        config.longBreakDuration * 60;
    
    const progressPercent = initialDurationForMode > 0 ? ((initialDurationForMode - currentTime) / initialDurationForMode) * 100 : 0;

    return (
        <>
            <h2 className="feature-title">Deep Focus Session</h2>
            <div className="focus-status" aria-live="polite">
                Current Mode: {currentMode === "work" ? "Work" : (currentMode === "shortBreak" ? "Short Break" : "Long Break")}
            </div>
            <div className="timer-display" aria-live="polite" aria-atomic="true">
                {formatFocusTime(currentTime)}
            </div>
            <div className="progress-bar-container">
                <div 
                    className="progress-bar" 
                    style={{ width: `${progressPercent}%` }}
                    role="progressbar"
                    aria-valuenow={Math.round(progressPercent)}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={`Focus session progress: ${Math.round(progressPercent)}%`}
                ></div>
            </div>
            <div className="controls" style={{ textAlign: 'center' }}>
                <button onClick={handleStartPause} aria-label={isActive ? "Pause session" : "Start session"}>
                    {isActive ? 'Pause' : (currentTime === 0 && currentMode !== "work" ? 'Start Next' : (currentTime === 0 && currentMode === "work" ? 'Restart Work' : 'Start'))}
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
                    <input type="number" id="workDur" value={config.workDuration} 
                           onChange={e => handleConfigChange('workDuration', Math.max(1, parseInt(e.target.value) || 1))} 
                           min="1" disabled={isActive}/>
                </div>
                <div className="input-group">
                    <label htmlFor="shortBreakDur">Short Break (min)</label>
                    <input type="number" id="shortBreakDur" value={config.shortBreakDuration} 
                           onChange={e => handleConfigChange('shortBreakDuration', Math.max(1, parseInt(e.target.value) || 1))} 
                           min="1" disabled={isActive}/>
                </div>
                <div className="input-group">
                    <label htmlFor="longBreakDur">Long Break (min)</label>
                    <input type="number" id="longBreakDur" value={config.longBreakDuration} 
                           onChange={e => handleConfigChange('longBreakDuration', Math.max(1, parseInt(e.target.value) || 1))} 
                           min="1" disabled={isActive}/>
                </div>
                <div className="input-group">
                    <label htmlFor="sessionsToLong">Sessions for Long Break</label>
                    <input type="number" id="sessionsToLong" value={config.sessionsBeforeLongBreak} 
                           onChange={e => handleConfigChange('sessionsBeforeLongBreak', Math.max(1, parseInt(e.target.value) || 1))} 
                           min="1" disabled={isActive}/>
                </div>
                 <div className="input-group toggle-group">
                    <label htmlFor="allowBreakSkipping">Allow Skipping Breaks</label>
                    <input 
                        type="checkbox" 
                        id="allowBreakSkipping" 
                        checked={config.allowBreakSkipping} 
                        onChange={e => handleConfigChange('allowBreakSkipping', e.target.checked)} 
                        disabled={isActive}
                        className="toggle-switch"
                    />
                </div>
            </div>
        </>
    );
};

interface WorldClockEntry {
    id: string;
    timezone: string;
    displayName: string; 
}

const WorldClockView: React.FC<{ clockFormat: ClockFormat }> = ({ clockFormat }) => {
    const [timezones, setTimezones] = useLocalStorage<WorldClockEntry[]>('worldClockTimezones', [
        { id: crypto.randomUUID(), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, displayName: `Local (${Intl.DateTimeFormat().resolvedOptions().timeZone.split('/').pop()?.replace('_', ' ')})` },
        { id: crypto.randomUUID(), timezone: 'America/New_York', displayName: 'New York' },
        { id: crypto.randomUUID(), timezone: 'Europe/London', displayName: 'London' },
        { id: crypto.randomUUID(), timezone: 'Asia/Tokyo', displayName: 'Tokyo' },
    ]);
    const [newTimezoneInput, setNewTimezoneInput] = useState('');
    const [currentTime, setCurrentTime] = useState(new Date());

    useEffect(() => {
        const timerId = setInterval(() => setCurrentTime(new Date()), 1000);
        return () => clearInterval(timerId);
    }, []);

    const formatWorldTime = (date: Date, tz: string, cf: ClockFormat) => {
        try {
            return date.toLocaleTimeString(cf === '12h' ? 'en-US' : 'en-GB', {
                timeZone: tz,
                hour12: cf === '12h',
                hour: 'numeric',
                minute: '2-digit',
                // second: '2-digit', // Optionally hide seconds for cleaner look
            });
        } catch (e) {
            console.warn(`Invalid timezone: ${tz}`, e);
            return "Invalid Timezone";
        }
    };
    
    const handleAddTimezone = () => {
        if (!newTimezoneInput.trim()) return;
        const potentialTz = newTimezoneInput.trim();
        // Basic check if it's a plausible IANA format (not foolproof)
        if (!/^[A-Za-z_]+\/[A-Za-z_]+(?:-[A-Za-z_]+)*$/.test(potentialTz) && potentialTz.toLowerCase() !== 'utc') {
             // Try to format once to see if it's valid, before adding
            try {
                new Date().toLocaleTimeString('en-US', { timeZone: potentialTz });
            } catch (e) {
                alert(`"${potentialTz}" is not a recognized IANA timezone name. Examples: America/New_York, Europe/Paris, UTC, Asia/Tokyo.`);
                return;
            }
        }


        if (!timezones.find(tz => tz.timezone.toLowerCase() === potentialTz.toLowerCase())) {
            const displayName = potentialTz.split('/').pop()?.replace('_', ' ') || potentialTz;
            setTimezones(prev => [...prev, { id: crypto.randomUUID(), timezone: potentialTz, displayName }]);
            setNewTimezoneInput('');
        } else {
            alert("Timezone already added.");
        }
    };

    const handleRemoveTimezone = (id: string) => {
        setTimezones(prev => prev.filter(tz => tz.id !== id));
    };

    return (
        <>
            <h2 className="feature-title">World Clock</h2>
            <div className="input-group">
                <label htmlFor="newTimezoneInput">Add IANA Timezone (e.g., Europe/Berlin)</label>
                <div style={{display: 'flex'}}>
                    <input 
                        type="text" 
                        id="newTimezoneInput" 
                        value={newTimezoneInput} 
                        onChange={e => setNewTimezoneInput(e.target.value)}
                        placeholder="America/Los_Angeles"
                        style={{flexGrow: 1, marginRight: '0.5rem'}}
                    />
                    <button onClick={handleAddTimezone} style={{minWidth: '80px', padding: '0.75rem 1rem'}}>Add</button>
                </div>
            </div>

            <ul className="world-clock-list">
                {timezones.map(tzEntry => (
                    <li key={tzEntry.id} className="world-clock-item">
                        <div className="world-clock-info">
                            <span className="world-clock-name">{tzEntry.displayName}</span>
                            <span className="world-clock-timezone">({tzEntry.timezone})</span>
                        </div>
                        <div className="world-clock-time" aria-live="polite">
                            {formatWorldTime(currentTime, tzEntry.timezone, clockFormat)}
                        </div>
                        <button onClick={() => handleRemoveTimezone(tzEntry.id)} className="remove-timezone-button danger" aria-label={`Remove ${tzEntry.displayName} timezone`}>
                            &times;
                        </button>
                    </li>
                ))}
                {timezones.length === 0 && <p style={{textAlign: 'center', opacity: 0.7}}>No timezones added yet.</p>}
            </ul>
        </>
    );
};


const container = document.getElementById('root');
if (container) {
    const root = createRoot(container);
    root.render(<App />);
}
