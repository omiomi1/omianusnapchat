// Firebase Configuration (Replace with your actual Firebase project config)
// Find this in your Firebase project settings -> Project overview -> Add app (web)
const firebaseConfig = {
    apiKey: "YOUR_API_KEY",
    authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
    projectId: "YOUR_PROJECT_ID",
    storageBucket: "YOUR_PROJECT_ID.appspot.com",
    messagingSenderId: "YOUR_MESSAGING_SENDER_ID",
    appId: "YOUR_APP_ID"
};

// Initialize Firebase
firebase.initializeApp(firebaseConfig);

const auth = firebase.auth();
const db = firebase.firestore();
const storage = firebase.storage();

// UI Elements
const loadingOverlay = document.getElementById('loadingOverlay');
const authSection = document.getElementById('authSection');
const appSection = document.getElementById('appSection');
const authForm = document.getElementById('authForm');
const emailInput = document.getElementById('email');
const passwordInput = document.getElementById('password');
const authSubmitBtn = document.getElementById('authSubmitBtn');
const googleSignInBtn = document.getElementById('googleSignInBtn');
const authMessage = document.getElementById('authMessage');
const logoutBtn = document.getElementById('logoutBtn');
const uploadSnapBtn = document.getElementById('uploadSnapBtn');
const snapsFeed = document.getElementById('snapsFeed');
const noSnapsMessage = document.getElementById('noSnapsMessage');

const uploadModal = document.getElementById('uploadModal');
const snapFileInput = document.getElementById('snapFile');
const fileNameDisplay = document.getElementById('fileName');
const uploadForm = document.getElementById('uploadForm');
const submitSnapBtn = document.getElementById('submitSnapBtn');
const uploadProgressContainer = document.getElementById('uploadProgressContainer');
const uploadProgressBar = document.getElementById('uploadProgressBar');
const uploadMessage = document.getElementById('uploadMessage');

const viewerModal = document.getElementById('viewerModal');
const viewerImage = document.getElementById('viewerImage');
const viewerVideo = document.getElementById('viewerVideo');
const timerOverlay = document.getElementById('timerOverlay');

let currentSnapViewerTimer; // To hold the countdown interval
let currentSnapIdViewing = null; // To track which snap is currently being viewed

// --- Firebase Authentication ---

auth.onAuthStateChanged(user => {
    if (user) {
        // User is signed in.
        console.log("User logged in:", user.email);
        authSection.style.display = 'none';
        appSection.style.display = 'flex';
        loadingOverlay.style.opacity = '0';
        loadingOverlay.style.pointerEvents = 'none';
        loadSnaps(); // Load snaps only after user is authenticated
    } else {
        // User is signed out.
        console.log("User logged out.");
        authSection.style.display = 'flex';
        appSection.style.display = 'none';
        loadingOverlay.style.opacity = '0';
        loadingOverlay.style.pointerEvents = 'none';
    }
});

authForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = emailInput.value;
    const password = passwordInput.value;
    authMessage.textContent = '';
    authSubmitBtn.disabled = true;
    authSubmitBtn.textContent = 'Processing...';

    try {
        // Try to sign in first
        await auth.signInWithEmailAndPassword(email, password);
        authMessage.textContent = 'Logged in successfully!';
        authMessage.className = 'mt-4 text-sm text-green-600';
    } catch (error) {
        if (error.code === 'auth/user-not-found' || error.code === 'auth/wrong-password') {
            try {
                // If sign-in fails (e.g., user not found), try to sign up
                await auth.createUserWithEmailAndPassword(email, password);
                authMessage.textContent = 'Account created and logged in!';
                authMessage.className = 'mt-4 text-sm text-green-600';
            } catch (signupError) {
                console.error("Auth error:", signupError.message);
                authMessage.textContent = signupError.message;
                authMessage.className = 'mt-4 text-sm text-red-500';
            }
        } else {
            console.error("Auth error:", error.message);
            authMessage.textContent = error.message;
            authMessage.className = 'mt-4 text-sm text-red-500';
        }
    } finally {
        authSubmitBtn.disabled = false;
        authSubmitBtn.textContent = 'Sign Up / Log In';
    }
});

googleSignInBtn.addEventListener('click', async () => {
    const provider = new firebase.auth.GoogleAuthProvider();
    try {
        await auth.signInWithPopup(provider);
    } catch (error) {
        console.error("Google Sign-In Error:", error.message);
        authMessage.textContent = error.message;
        authMessage.className = 'mt-4 text-sm text-red-500';
    }
});

logoutBtn.addEventListener('click', async () => {
    try {
        await auth.signOut();
    } catch (error) {
        console.error("Logout Error:", error.message);
        alert("Logout failed: " + error.message);
    }
});

// --- Snap Upload Functionality ---

uploadSnapBtn.addEventListener('click', openUploadModal);

function openUploadModal() {
    uploadModal.classList.add('active');
    // Reset form states
    uploadForm.reset();
    fileNameDisplay.textContent = '';
    uploadProgressContainer.classList.add('hidden');
    uploadProgressBar.style.width = '0%';
    uploadMessage.textContent = '';
    submitSnapBtn.disabled = false;
    submitSnapBtn.textContent = 'Share Snap';
}

function closeUploadModal() {
    uploadModal.classList.remove('active');
}

snapFileInput.addEventListener('change', (e) => {
    if (e.target.files.length > 0) {
        fileNameDisplay.textContent = e.target.files[0].name;
    } else {
        fileNameDisplay.textContent = '';
    }
});

uploadForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const file = snapFileInput.files[0];
    if (!file) {
        uploadMessage.textContent = 'Please select a file to upload.';
        uploadMessage.className = 'text-sm text-red-500 mt-2';
        return;
    }

    submitSnapBtn.disabled = true;
    submitSnapBtn.textContent = 'Uploading...';
    uploadProgressContainer.classList.remove('hidden');
    uploadMessage.textContent = '';

    const currentUser = auth.currentUser;
    if (!currentUser) {
        uploadMessage.textContent = 'You must be logged in to upload.';
        uploadMessage.className = 'text-sm text-red-500 mt-2';
        submitSnapBtn.disabled = false;
        submitSnapBtn.textContent = 'Share Snap';
        return;
    }

    const storageRef = storage.ref();
    const filePath = `snaps/${currentUser.uid}/${Date.now()}_${file.name}`;
    const snapRef = storageRef.child(filePath);

    const uploadTask = snapRef.put(file);

    uploadTask.on('state_changed',
        (snapshot) => {
            const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
            uploadProgressBar.style.width = `${progress}%`;
            console.log('Upload is ' + progress + '% done');
        },
        (error) => {
            console.error("Upload failed:", error);
            uploadMessage.textContent = `Upload failed: ${error.message}`;
            uploadMessage.className = 'text-sm text-red-500 mt-2';
            submitSnapBtn.disabled = false;
            submitSnapBtn.textContent = 'Share Snap';
        },
        async () => {
            // Upload complete, get download URL and save to Firestore
            try {
                const downloadURL = await snapRef.getDownloadURL();
                const fileType = file.type.startsWith('image/') ? 'image' : 'video';

                await db.collection('snaps').add({
                    userId: currentUser.uid,
                    userName: currentUser.displayName || currentUser.email.split('@')[0], // Use display name or part of email
                    timestamp: firebase.firestore.FieldValue.serverTimestamp(),
                    storagePath: filePath,
                    mediaURL: downloadURL,
                    type: fileType,
                    firstViewedAt: null, // Marks when the snap was first opened by ANY user
                    expired: false,      // Marks if the snap has expired (after 10s of first view)
                    viewedBy: []         // Array of user IDs who have seen this snap
                });

                uploadMessage.textContent = 'Snap uploaded successfully!';
                uploadMessage.className = 'text-sm text-green-600 mt-2';
                submitSnapBtn.textContent = 'Shared!';
                setTimeout(closeUploadModal, 1500); // Close modal after success
            } catch (error) {
                console.error("Failed to save snap data:", error);
                uploadMessage.textContent = `Failed to save snap data: ${error.message}`;
                uploadMessage.className = 'text-sm text-red-500 mt-2';
            } finally {
                submitSnapBtn.disabled = false;
                submitSnapBtn.textContent = 'Share Snap';
                uploadProgressContainer.classList.add('hidden');
                uploadProgressBar.style.width = '0%';
            }
        }
    );
});


// --- Snap Feed Real-time Updates ---

function loadSnaps() {
    // Listen for real-time updates on snaps
    // Filter for snaps not yet expired.
    // In a real app, you might filter by "friends" or snaps shared with the current user.
    db.collection('snaps')
      .where('expired', '==', false) // Only show non-expired snaps
      .orderBy('timestamp', 'desc') // Show newest first
      .onSnapshot(snapshot => {
            snapsFeed.innerHTML = ''; // Clear current feed
            const currentUser = auth.currentUser;
            let hasSnaps = false;

            snapshot.forEach(doc => {
                const snap = doc.data();
                const snapId = doc.id;

                // Check if snap has been viewed by current user or if it's past its global 10s window
                const isViewedByCurrentUser = snap.viewedBy && currentUser && snap.viewedBy.includes(currentUser.uid);
                const isGloballyExpired = snap.firstViewedAt && (Date.now() - snap.firstViewedAt.toDate().getTime()) >= 10000;

                // If a snap is globally expired, we hide it immediately on the client.
                // A Firebase Cloud Function should handle actual deletion from Storage/Firestore.
                if (isGloballyExpired) {
                    console.log(`Snap ${snapId} is globally expired.`);
                    // Optionally, trigger a cleanup function here if this was server-less from client,
                    // but server-side function is preferred for reliability.
                    return; // Skip rendering this snap
                }

                // If current user has viewed it, and it hasn't globally expired yet,
                // we still don't show it again to the current user.
                if (isViewedByCurrentUser) {
                    console.log(`Snap ${snapId} already viewed by ${currentUser.uid}`);
                    return; // Skip rendering for current user
                }


                hasSnaps = true;
                const snapCard = document.createElement('div');
                snapCard.className = 'snap-card bg-gray-100 rounded-xl shadow-lg hover:shadow-xl transition-all duration-300 relative overflow-hidden';
                snapCard.dataset.id = snapId;

                const mediaElement = snap.type === 'image' ?
                    `<img src="${snap.mediaURL}" alt="Snap from ${snap.userName}" class="w-full h-full object-cover">` :
                    `<video src="${snap.mediaURL}" controls preload="metadata" class="w-full h-full object-cover"></video>`;

                snapCard.innerHTML = `
                    <div class="w-full relative pb-[100%]"> <!-- Aspect ratio box -->
                        ${mediaElement}
                        <div class="snap-card-overlay absolute bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-black via-transparent to-transparent text-white">
                            <span class="font-semibold">${snap.userName}</span>
                        </div>
                        <span class="snap-card-status absolute top-3 right-3 bg-white text-orange-500 px-3 py-1 rounded-full text-xs font-bold shadow-md">New</span>
                    </div>
                `;
                snapCard.addEventListener('click', () => openViewerModal(snapId, snap));
                snapsFeed.appendChild(snapCard);
            });

            if (hasSnaps) {
                noSnapsMessage.classList.add('hidden');
            } else {
                noSnapsMessage.classList.remove('hidden');
            }
            console.log('Snaps updated.');
        }, error => {
            console.error("Error loading snaps:", error);
            noSnapsMessage.classList.remove('hidden');
            noSnapsMessage.innerHTML = `<p class="text-lg text-red-500">Error loading snaps: ${error.message}</p>`;
        });
}

// --- Snap Viewer Functionality ---

function openViewerModal(snapId, snap) {
    currentSnapIdViewing = snapId;
    viewerImage.style.display = 'none';
    viewerVideo.style.display = 'none';
    clearInterval(currentSnapViewerTimer); // Clear any existing timer

    if (snap.type === 'image') {
        viewerImage.src = snap.mediaURL;
        viewerImage.style.display = 'block';
    } else {
        viewerVideo.src = snap.mediaURL;
        viewerVideo.style.display = 'block';
        viewerVideo.play();
    }

    viewerModal.classList.add('active');
    startSnapTimer(snapId, snap);
}

function closeViewerModal() {
    viewerModal.classList.remove('active');
    viewerImage.src = '';
    viewerVideo.src = '';
    viewerVideo.pause();
    clearInterval(currentSnapViewerTimer); // Stop the timer when closing
    currentSnapIdViewing = null;
}

async function startSnapTimer(snapId, snapData) {
    let timeLeft = 10;
    timerOverlay.textContent = timeLeft;
    timerOverlay.style.opacity = '1';

    const currentUser = auth.currentUser;
    if (!currentUser) {
        console.error("No current user to mark snap as viewed.");
        closeViewerModal();
        return;
    }

    const snapRef = db.collection('snaps').doc(snapId);

    // Update snap in Firestore: mark as viewed by current user and set firstViewedAt if not set
    try {
        await db.runTransaction(async (transaction) => {
            const doc = await transaction.get(snapRef);
            if (!doc.exists) {
                throw "Snap does not exist!";
            }

            const snap = doc.data();
            const updates = {};

            // Mark current user as viewer
            if (!snap.viewedBy.includes(currentUser.uid)) {
                updates.viewedBy = firebase.firestore.FieldValue.arrayUnion(currentUser.uid);
            }

            // Set firstViewedAt if it's the first time ANYONE views it
            if (!snap.firstViewedAt) {
                updates.firstViewedAt = firebase.firestore.FieldValue.serverTimestamp();
            }

            if (Object.keys(updates).length > 0) {
                transaction.update(snapRef, updates);
                console.log(`Snap ${snapId} updated: firstViewedAt set / viewedBy added.`);
            }
        });
    } catch (e) {
        console.error("Error updating snap for viewing:", e);
        closeViewerModal();
        return;
    }

    currentSnapViewerTimer = setInterval(() => {
        timeLeft--;
        timerOverlay.textContent = timeLeft;

        if (timeLeft <= 0) {
            clearInterval(currentSnapViewerTimer);
            timerOverlay.style.opacity = '0';
            closeViewerModal(); // Close the modal for the current viewer

            // Client-side removal of the snap card from the feed
            const snapCardToRemove = document.querySelector(`.snap-card[data-id="${snapId}"]`);
            if (snapCardToRemove) {
                snapCardToRemove.remove();
            }

            // Mark snap as expired in Firestore after its 10-second global viewing window
            // This flag will tell a Firebase Cloud Function to perform the actual deletion.
            // Client-side should NOT delete from storage directly for security reasons.
            // This update ensures it's removed from other users' feeds too in real-time.
            snapRef.update({ expired: true })
                .then(() => {
                    console.log(`Snap ${snapId} marked as expired in Firestore. A Cloud Function should now delete it.`);
                })
                .catch(error => {
                    console.error("Error marking snap as expired:", error);
                });
        }
    }, 1000);
}

// --- Firebase Cloud Function (Conceptual, not implemented in this client-side code) ---
/*
* IMPORTANT: For actual deletion of media from Storage and Firestore after 10 seconds,
* a Firebase Cloud Function is HIGHLY RECOMMENDED.
*
* Here's a conceptual outline of such a function:
*
* Function 1: `onSnapCreate` (optional, for setting up initial expiration if needed, or lifecycle management)
*   - Trigger: Firestore `onCreate` on `snaps` collection.
*   - Action: Could set a 'deletionScheduledAt' timestamp or simply rely on `firstViewedAt` + 10s.
*
* Function 2: `deleteExpiredSnap`
*   - Trigger: Could be a scheduled Cloud Function (e.g., runs every 5 minutes and checks for `expired: true` snaps older than a certain threshold).
*   - OR, more robustly, a Firestore `onUpdate` trigger on `snaps` collection where `expired` field changes to `true`.
*   - Action:
*     1. Read the snap document.
*     2. Get `storagePath` and `mediaURL`.
*     3. Delete the file from Firebase Storage using `storage.bucket().file(storagePath).delete()`.
*     4. Delete the document from Firestore using `db.collection('snaps').doc(snapId).delete()`.
*     5. Handle errors and log.
*
* This client-side code *marks* a snap as `expired: true` after its 10-second window.
* The Cloud Function then picks up this change and performs the actual secure deletion.
* Without a Cloud Function, files would remain in Storage and Firestore, only hidden from the UI.
*/