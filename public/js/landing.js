(function () {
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

  const SVG_CAM_ON =
    '<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"></path></svg>';
  const SVG_CAM_OFF =
    '<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636"></path></svg>';
  const SVG_MIC_ON =
    '<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z"></path></svg>';
  const SVG_MIC_OFF =
    '<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z"></path><path stroke-linecap="round" stroke-linejoin="round" d="M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2"></path></svg>';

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

  window.__parotCleanup = stopCurrentStream;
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
      createButton.textContent = 'Creating Room...';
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
      cam.innerHTML = camAllowed ? SVG_CAM_ON : SVG_CAM_OFF;
      refreshPreview();
    });
  }

  if (mic) {
    mic.addEventListener('click', () => {
      micAllowed = !micAllowed;
      mic.className = micAllowed
        ? 'w-11 h-11 rounded-full bg-purple-600 text-white flex items-center justify-center hover:bg-purple-700 transition'
        : 'w-11 h-11 rounded-full bg-red-600 text-white flex items-center justify-center hover:bg-red-700 transition';
      mic.innerHTML = micAllowed ? SVG_MIC_ON : SVG_MIC_OFF;
      refreshPreview();
    });
  }
})();
