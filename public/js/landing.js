const createButton = document.querySelector('#createroom');
const videoCont = document.querySelector('.video-self');
const codeCont = document.querySelector('#roomcode');
const joinBut = document.querySelector('#joinroom');
const mic = document.querySelector('#mic');
const cam = document.querySelector('#webcam');
const statusBadge = document.querySelector('#mediaStatusBadge');
const cameraFallback = document.querySelector('#cameraFallback');

let micAllowed = true;
let camAllowed = true;
let currentStream = null;

function stopCurrentStream() {
  if (currentStream) {
    currentStream.getTracks().forEach((t) => t.stop());
    currentStream = null;
  }
}

async function refreshPreview() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    if (statusBadge) statusBadge.textContent = 'Chat/Board Ready';
    if (cameraFallback) cameraFallback.classList.remove('hidden');
    return;
  }

  stopCurrentStream();

  if (!camAllowed && !micAllowed) {
    if (videoCont) videoCont.srcObject = null;
    if (cameraFallback) cameraFallback.classList.remove('hidden');
    if (statusBadge) statusBadge.textContent = 'Devices Muted';
    return;
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: camAllowed,
      audio: micAllowed,
    });
    currentStream = stream;
    if (videoCont) videoCont.srcObject = stream;
    if (cameraFallback) cameraFallback.classList.toggle('hidden', camAllowed);
    if (statusBadge) statusBadge.textContent = 'Devices Ready';
  } catch (err) {
    if (statusBadge) statusBadge.textContent = 'No Camera/Mic Detected';
    if (cameraFallback) cameraFallback.classList.remove('hidden');
  }
}

refreshPreview();

function generateRoomCode() {
  return 'parot-xxxx-yxxx'.replace(/[xy]/g, function (c) {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

if (createButton) {
  createButton.addEventListener('click', (e) => {
    e.preventDefault();
    createButton.disabled = true;
    createButton.innerHTML = '<i class="fas fa-spinner fa-spin"></i><span>Creating Room...</span>';
    stopCurrentStream();
    location.href = `/room?room=${generateRoomCode()}`;
  });
}

if (joinBut) {
  joinBut.addEventListener('click', (e) => {
    e.preventDefault();
    const code = codeCont.value.trim();
    if (!code) {
      codeCont.classList.add('ring-2', 'ring-red-500');
      codeCont.focus();
      return;
    }
    stopCurrentStream();
    location.href = `/room?room=${encodeURIComponent(code)}`;
  });
}

if (codeCont) {
  codeCont.addEventListener('input', () => {
    codeCont.classList.remove('ring-2', 'ring-red-500');
  });
  codeCont.addEventListener('keypress', (e) => {
    if (e.key === 'Enter' && joinBut) joinBut.click();
  });
}

if (cam) {
  cam.addEventListener('click', () => {
    camAllowed = !camAllowed;
    cam.className = camAllowed
      ? 'w-11 h-11 rounded-full bg-purple-600 text-white flex items-center justify-center hover:bg-purple-700 transition'
      : 'w-11 h-11 rounded-full bg-red-600 text-white flex items-center justify-center hover:bg-red-700 transition';
    cam.innerHTML = camAllowed ? '<i class="fas fa-video"></i>' : '<i class="fas fa-video-slash"></i>';
    refreshPreview();
  });
}

if (mic) {
  mic.addEventListener('click', () => {
    micAllowed = !micAllowed;
    mic.className = micAllowed
      ? 'w-11 h-11 rounded-full bg-purple-600 text-white flex items-center justify-center hover:bg-purple-700 transition'
      : 'w-11 h-11 rounded-full bg-red-600 text-white flex items-center justify-center hover:bg-red-700 transition';
    mic.innerHTML = micAllowed ? '<i class="fas fa-microphone"></i>' : '<i class="fas fa-microphone-slash"></i>';
    refreshPreview();
  });
}
