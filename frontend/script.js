// --- TVBox Aggregator script.js - Final Version 4.0 ---
// This version is rewritten to be simpler and more robust,
// aligning with the simplified backend logic in the new _worker.js.

const startBtn = document.getElementById('startButton');
const logOutput = document.getElementById('log-output');
const statusDisplay = document.getElementById('status');
const resultLink = document.getElementById('result-link');

let intervalId = null;

/**
 * Polls the backend for the status of a given task.
 * @param {string} taskId - The ID of the task to poll.
 */
async function pollTaskStatus(taskId) {
    if (!taskId) return;

    try {
        const response = await fetch(`/api/task-status?taskId=${taskId}`);
        if (!response.ok) {
            // If the task is not found (404), it might still be initializing.
            // We'll just wait for the next poll.
            if (response.status === 404) {
                statusDisplay.textContent = 'Status: Initializing task...';
                return;
            }
            const detail = await response.text();
            throw new Error(`HTTP ${response.status}: ${detail || response.statusText}`);
        }

        const data = await response.json();

        // Update UI elements with the latest state from the backend.
        logOutput.textContent = data.logs || 'Waiting for logs...';
        logOutput.scrollTop = logOutput.scrollHeight;
        statusDisplay.textContent = `Status: ${data.status}`;

        // Handle terminal states: completed or failed.
        if (data.status === 'completed') {
            statusDisplay.className = 'status-completed';
            resultLink.innerHTML = `Subscription URL: <a href="/subscribe.json" target="_blank">${window.location.origin}/subscribe.json</a>`;
            clearInterval(intervalId); // Stop polling
            startBtn.disabled = false;
        } else if (data.status === 'failed') {
            statusDisplay.className = 'status-failed';
            statusDisplay.textContent = `Status: Task failed - ${data.error || 'Unknown error'}`;
            clearInterval(intervalId); // Stop polling
            startBtn.disabled = false;
        } else {
            statusDisplay.className = 'status-running';
        }

    } catch (error) {
        console.error('Polling failed:', error);
        const message = error instanceof Error ? error.message : String(error);
        logOutput.textContent = `Error: ${message}`;
        statusDisplay.textContent = `Status: Polling failed - ${message}`;
        statusDisplay.className = 'status-failed';
        clearInterval(intervalId);
        startBtn.disabled = false;
    }
}

/**
 * Event listener for the start button.
 */
startBtn.addEventListener('click', async () => {
    // 1. Reset UI to initial state.
    startBtn.disabled = true;
    logOutput.textContent = 'Sending a request to start the task...';
    statusDisplay.textContent = 'Status: Sending request...';
    statusDisplay.className = 'status-pending';
    resultLink.textContent = 'The subscription URL will appear here when the task completes.';
    if (intervalId) clearInterval(intervalId);

    try {
        // 2. Call the backend to start the task.
        const response = await fetch('/api/start-task', { method: 'POST' });
        if (!response.ok) {
            const detail = await response.text();
            throw new Error(`Failed to start task (HTTP ${response.status}): ${detail || response.statusText}`);
        }
        const data = await response.json();

        if (!data.taskId) {
            throw new Error('The server did not return a valid task ID.');
        }

        // 3. Start polling for the status of the returned task ID.
        statusDisplay.textContent = 'Status: Task started. Checking its status...';
        statusDisplay.className = 'status-running';
        intervalId = setInterval(() => pollTaskStatus(data.taskId), 3000);

    } catch (error) {
        console.error('Failed to start task:', error);
        const message = error instanceof Error ? error.message : String(error);
        logOutput.textContent = `Error: ${message}`;
        statusDisplay.textContent = 'Status: Start failed';
        statusDisplay.className = 'status-failed';
        startBtn.disabled = false;
    }
});
