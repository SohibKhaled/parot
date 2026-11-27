const socket = io();
const myvideo = document.querySelector('#vd1');
const roomid = params.get('room');
let username = 'Guest';
const chatRoom = document.querySelector('#chat-panel');
const attendeesPanel = document.querySelector('#attendees-panel');
const chatInputBar = document.querySelector('#chat-input-bar');
const tabChats = document.querySelector('#tab-chats');
const tabAttendees = document.querySelector('#tab-attendees');
const attCount = document.querySelector('#att-count');
const sendButton = document.querySelector('.chat-send');
const messageField = document.querySelector('.chat-input');
const videoContainer = document.querySelector('#vcont');
const overlayContainer = document.querySelector('#overlay');
const continueButt = document.querySelector('.continue-name');
const nameField = document.querySelector('#name-field');
const videoButt = document.querySelector('.novideo');
const audioButt = document.querySelector('.audio');
const cutCall = document.querySelector('.cutcall');
const screenShareButt = document.querySelector('.screenshare');
const whiteboardButt = document.querySelector('.board-icon');

// Whiteboard
const whiteboardCont = document.querySelector('.whiteboard-cont');
const canvas = document.querySelector('#whiteboard');
const ctx = canvas.getContext('2d');

let boardVisible = false;
whiteboardCont.style.visibility = 'hidden';

let isDrawing = false;
let x = 0;
let y = 0;
let color = 'black';
let drawsize = 3;

function fitToContainer(el) {
  el.style.width = '100%';
  el.style.height = '100%';
  el.width = el.offsetWidth || 800;
  el.height = el.offsetHeight || 500;
}

fitToContainer(canvas);

socket.on('getCanvas', (url) => {
  if (!url) return;
  const img = new Image();
  img.onload = () => ctx.drawImage(img, 0, 0);
  img.src = url;
});

function setColor(newcolor) {
  color = newcolor;
  drawsize = 3;
}

function setEraser() {
  color = 'white';
  drawsize = 14;
}

function downloadBoard() {
  const link = document.createElement('a');
  link.download = `parot-whiteboard-${roomid}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

window.onresize = () => fitToContainer(canvas);

function clearBoard() {
  if (window.confirm('Are you sure you want to clear board? This cannot be undone')) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    socket.emit('store canvas', canvas.toDataURL());
    socket.emit('clearBoard');
  }
}

socket.on('clearBoard', () => {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
});

function drawLine(newx, newy, oldx, oldy, strokeColor, strokeWidth) {
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = strokeWidth;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(oldx, oldy);
  ctx.lineTo(newx, newy);
  ctx.stroke();
  ctx.closePath();
}

canvas.addEventListener('mousedown', (e) => {
  x = e.offsetX;
  y = e.offsetY;
  isDrawing = true;
});

canvas.addEventListener('mousemove', (e) => {
  if (!isDrawing) return;
  drawLine(e.offsetX, e.offsetY, x, y, color, drawsize);
  socket.emit('draw', e.offsetX, e.offsetY, x, y, color, drawsize);
  socket.emit('store canvas', canvas.toDataURL());
  x = e.offsetX;
  y = e.offsetY;
});

window.addEventListener('mouseup', () => {
  isDrawing = false;
});

socket.on('draw', (newX, newY, prevX, prevY, remoteColor, remoteSize) => {
  drawLine(newX, newY, prevX, prevY, remoteColor, remoteSize);
});

// Tabs: Chats / Attendees
tabChats.addEventListener('click', () => {
  chatRoom.classList.remove('hidden');
  chatInputBar.classList.remove('hidden');
  attendeesPanel.classList.add('hidden');
  tabChats.classList.add('font-bold', 'text-purple-700');
  tabAttendees.classList.remove('font-bold', 'text-purple-700');
});

tabAttendees.addEventListener('click', () => {
  attendeesPanel.classList.remove('hidden');
  chatRoom.classList.add('hidden');
  chatInputBar.classList.add('hidden');
  tabAttendees.classList.add('font-bold', 'text-purple-700');
  tabChats.classList.remove('font-bold', 'text-purple-700');
});

function renderAttendees(list) {
  if (!Array.isArray(list)) return;
  if (attCount) attCount.textContent = String(list.length);
  attendeesPanel.innerHTML = '';
  list.forEach((p) => {
    const row = document.createElement('div');
    row.className = 'flex items-center justify-between p-2.5 rounded-lg bg-gray-100 text-sm';
    const nameEl = document.createElement('span');
    nameEl.className = 'font-semibold text-gray-800';
    nameEl.textContent = p.name + (p.id === socket.id ? ' (You)' : '');
    const icons = document.createElement('span');
    icons.className = 'text-xs text-gray-500 space-x-2';
    icons.innerHTML = `<i class="fas ${p.mic === 'on' ? 'fa-microphone text-emerald-600' : 'fa-microphone-slash text-red-500'}"></i> <i class="fas ${p.video === 'on' ? 'fa-video text-emerald-600' : 'fa-video-slash text-red-500'}"></i>`;
    row.appendChild(nameEl);
    row.appendChild(icons);
    attendeesPanel.appendChild(row);
  });
}

socket.on('attendees', renderAttendees);

// Media & WebRTC
let videoAllowed = 1;
let audioAllowed = 1;
let micInfo = {};
let videoInfo = {};
const mymuteicon = document.querySelector('#mymuteicon');
const myvideooff = document.querySelector('#myvideooff');
mymuteicon.style.visibility = 'hidden';
myvideooff.style.visibility = 'hidden';

const configuration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun.stunprotocol.org' },
  ],
};

const mediaConstraints = { video: true, audio: true };
let connections = {};
let cName = {};
let audioTrackSent = {};
let videoTrackSent = {};
let mystream = null;

document.querySelector('.roomcode').textContent = roomid;

function CopyClassText() {
  const btn = document.querySelector('.copycode-button');
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(roomid).catch(() => {});
  }
  btn.textContent = 'Copied!';
  setTimeout(() => {
    btn.textContent = 'Copy Code';
  }, 3000);
}

continueButt.addEventListener('click', () => {
  if (!nameField.value.trim()) return;
  username = nameField.value.trim();
  overlayContainer.style.visibility = 'hidden';
  document.querySelector('#myname').textContent = `${username} (You)`;
  socket.emit('join room', roomid, username);
});

nameField.addEventListener('keyup', (event) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    continueButt.click();
  }
});

socket.on('user count', (count) => {
  videoContainer.className = count > 1 ? 'video-cont' : 'video-cont-single';
});

async function getSafeLocalStream() {
  if (mystream) return mystream;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return null;
  try {
    const stream = await navigator.mediaDevices.getUserMedia(mediaConstraints);
    mystream = stream;
    myvideo.srcObject = stream;
    myvideo.muted = true;
    return stream;
  } catch (err) {
    console.warn('Media device unavailable, continuing in chat/board mode:', err.name);
    myvideooff.style.visibility = 'visible';
    return null;
  }
}

function createPeerElement(sid) {
  if (document.getElementById(sid)) return;
  const vidCont = document.createElement('div');
  const newvideo = document.createElement('video');
  const name = document.createElement('div');
  const muteIcon = document.createElement('div');
  const videoOff = document.createElement('div');

  videoOff.classList.add('video-off');
  muteIcon.classList.add('mute-icon');
  name.classList.add('nametag');
  name.textContent = cName[sid] || 'Participant';

  vidCont.id = sid;
  muteIcon.id = `mute${sid}`;
  videoOff.id = `vidoff${sid}`;
  muteIcon.innerHTML = `<i class="fas fa-microphone-slash"></i>`;
  videoOff.textContent = 'Video Off';
  vidCont.classList.add('video-box');
  newvideo.classList.add('video-frame');
  newvideo.autoplay = true;
  newvideo.playsInline = true;
  newvideo.id = `video${sid}`;

  muteIcon.style.visibility = micInfo[sid] === 'on' ? 'hidden' : 'visible';
  videoOff.style.visibility = videoInfo[sid] === 'on' ? 'hidden' : 'visible';

  vidCont.appendChild(newvideo);
  vidCont.appendChild(name);
  vidCont.appendChild(muteIcon);
  vidCont.appendChild(videoOff);
  videoContainer.appendChild(vidCont);
  return newvideo;
}

async function handleVideoOffer(offer, sid, cname, micinf, vidinf) {
  cName[sid] = cname;
  micInfo[sid] = micinf;
  videoInfo[sid] = vidinf;
  connections[sid] = new RTCPeerConnection(configuration);

  connections[sid].onicecandidate = (event) => {
    if (event.candidate) socket.emit('new icecandidate', event.candidate, sid);
  };

  connections[sid].ontrack = (event) => {
    const vidEl = createPeerElement(sid) || document.getElementById(`video${sid}`);
    if (vidEl && event.streams && event.streams[0]) vidEl.srcObject = event.streams[0];
  };

  connections[sid].onremovetrack = () => {
    const el = document.getElementById(sid);
    if (el) el.remove();
  };

  connections[sid].onnegotiationneeded = () => {
    connections[sid]
      .createOffer()
      .then((o) => connections[sid].setLocalDescription(o))
      .then(() => socket.emit('video-offer', connections[sid].localDescription, sid))
      .catch(console.warn);
  };

  try {
    await connections[sid].setRemoteDescription(new RTCSessionDescription(offer));
    const localStream = await getSafeLocalStream();
    if (localStream) {
      localStream.getTracks().forEach((track) => {
        connections[sid].addTrack(track, localStream);
        if (track.kind === 'audio') {
          audioTrackSent[sid] = track;
          if (!audioAllowed) track.enabled = false;
        } else {
          videoTrackSent[sid] = track;
          if (!videoAllowed) track.enabled = false;
        }
      });
    }
    const answer = await connections[sid].createAnswer();
    await connections[sid].setLocalDescription(answer);
    socket.emit('video-answer', connections[sid].localDescription, sid);
  } catch (err) {
    console.warn('Error handling video offer:', err);
  }
}

socket.on('video-offer', handleVideoOffer);

socket.on('new icecandidate', (candidate, sid) => {
  if (connections[sid]) {
    connections[sid].addIceCandidate(new RTCIceCandidate(candidate)).catch(console.warn);
  }
});

socket.on('video-answer', (answer, sid) => {
  if (connections[sid]) {
    connections[sid].setRemoteDescription(new RTCSessionDescription(answer)).catch(console.warn);
  }
});

socket.on('join room', async (conc, cnames, micinfo, videoinfo) => {
  socket.emit('getCanvas');
  if (cnames) cName = cnames;
  if (micinfo) micInfo = micinfo;
  if (videoinfo) videoInfo = videoinfo;

  const localStream = await getSafeLocalStream();

  if (conc && conc.length > 0) {
    conc.forEach((sid) => {
      connections[sid] = new RTCPeerConnection(configuration);

      connections[sid].onicecandidate = (event) => {
        if (event.candidate) socket.emit('new icecandidate', event.candidate, sid);
      };

      connections[sid].ontrack = (event) => {
        const vidEl = createPeerElement(sid) || document.getElementById(`video${sid}`);
        if (vidEl && event.streams && event.streams[0]) vidEl.srcObject = event.streams[0];
      };

      connections[sid].onremovetrack = () => {
        const el = document.getElementById(sid);
        if (el) el.remove();
      };

      connections[sid].onnegotiationneeded = () => {
        connections[sid]
          .createOffer()
          .then((offer) => connections[sid].setLocalDescription(offer))
          .then(() => socket.emit('video-offer', connections[sid].localDescription, sid))
          .catch(console.warn);
      };

      if (localStream) {
        localStream.getTracks().forEach((track) => {
          connections[sid].addTrack(track, localStream);
          if (track.kind === 'audio') audioTrackSent[sid] = track;
          else videoTrackSent[sid] = track;
        });
      }
    });
  }
});

socket.on('remove peer', (sid) => {
  const el = document.getElementById(sid);
  if (el) el.remove();
  if (connections[sid]) {
    connections[sid].close();
    delete connections[sid];
  }
});

// Chat (XSS safe)
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

sendButton.addEventListener('click', () => {
  const msg = messageField.value.trim();
  if (!msg) return;
  messageField.value = '';
  socket.emit('message', msg, username, roomid);
});

messageField.addEventListener('keyup', (event) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    sendButton.click();
  }
});

socket.on('message', (msg, sendername, time) => {
  chatRoom.innerHTML += `<div class="message">
    <div class="info">
      <div class="username">${escapeHtml(sendername)}</div>
      <div class="time">${escapeHtml(time)}</div>
    </div>
    <div class="content">${escapeHtml(msg)}</div>
  </div>`;
  chatRoom.scrollTop = chatRoom.scrollHeight;
});

// Media controls
let screenshareEnabled = false;
screenShareButt.addEventListener('click', async () => {
  try {
    let mediaStream;
    if (!screenshareEnabled) {
      mediaStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
    } else {
      mediaStream = await navigator.mediaDevices.getUserMedia({ video: true });
    }
    screenshareEnabled = !screenshareEnabled;
    const newTrack = mediaStream.getVideoTracks()[0];
    for (const key in connections) {
      const sender = connections[key].getSenders().find((s) => s.track && s.track.kind === 'video');
      if (sender) sender.replaceTrack(newTrack);
    }
    myvideo.srcObject = new MediaStream([newTrack]);
    myvideo.muted = true;
    mystream = myvideo.srcObject;
    newTrack.onended = () => {
      if (screenshareEnabled) screenShareButt.click();
    };
  } catch (e) {
    alert('Unable to share screen: ' + e.message);
  }
});

videoButt.addEventListener('click', () => {
  videoAllowed = videoAllowed ? 0 : 1;
  for (const key in videoTrackSent) videoTrackSent[key].enabled = Boolean(videoAllowed);
  if (mystream) mystream.getVideoTracks().forEach((t) => (t.enabled = Boolean(videoAllowed)));
  videoButt.innerHTML = videoAllowed ? '<i class="fas fa-video"></i>' : '<i class="fas fa-video-slash"></i>';
  videoButt.style.backgroundColor = videoAllowed ? 'purple' : '#b12c2c';
  myvideooff.style.visibility = videoAllowed ? 'hidden' : 'visible';
  socket.emit('action', videoAllowed ? 'videoon' : 'videooff');
});

audioButt.addEventListener('click', () => {
  audioAllowed = audioAllowed ? 0 : 1;
  for (const key in audioTrackSent) audioTrackSent[key].enabled = Boolean(audioAllowed);
  if (mystream) mystream.getAudioTracks().forEach((t) => (t.enabled = Boolean(audioAllowed)));
  audioButt.innerHTML = audioAllowed ? '<i class="fas fa-microphone"></i>' : '<i class="fas fa-microphone-slash"></i>';
  audioButt.style.backgroundColor = audioAllowed ? 'purple' : '#b12c2c';
  mymuteicon.style.visibility = audioAllowed ? 'hidden' : 'visible';
  socket.emit('action', audioAllowed ? 'unmute' : 'mute');
});

socket.on('action', (msg, sid) => {
  const muteEl = document.querySelector(`#mute${sid}`);
  const vidEl = document.querySelector(`#vidoff${sid}`);
  if (msg === 'mute' && muteEl) muteEl.style.visibility = 'visible';
  if (msg === 'unmute' && muteEl) muteEl.style.visibility = 'hidden';
  if (msg === 'videooff' && vidEl) vidEl.style.visibility = 'visible';
  if (msg === 'videoon' && vidEl) vidEl.style.visibility = 'hidden';
});

whiteboardButt.addEventListener('click', () => {
  boardVisible = !boardVisible;
  whiteboardCont.style.visibility = boardVisible ? 'visible' : 'hidden';
});

cutCall.addEventListener('click', () => {
  if (mystream) mystream.getTracks().forEach((t) => t.stop());
  location.href = '/dashboard';
});