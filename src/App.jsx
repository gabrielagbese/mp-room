import React, { useState, useRef, useEffect, Suspense, useCallback } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { OrbitControls, Box, Sphere, Cylinder } from '@react-three/drei'
import { Pose } from '@mediapipe/pose'
import { Camera } from '@mediapipe/camera_utils'
import './App.css'

// Stick Figure Component
function StickFigure({ position, rotation }) {
  const groupRef = useRef()

  useFrame(() => {
    if (groupRef.current) {
      groupRef.current.position.set(position.x, position.y, position.z)
      groupRef.current.rotation.y = rotation
    }
  })

  return (
    <group ref={groupRef}>
      {/* Head */}
      <Sphere args={[0.15]} position={[0, 1.7, 0]}>
        <meshStandardMaterial color="#ffdbac" />
      </Sphere>

      {/* Body */}
      <Cylinder args={[0.08, 0.08, 0.8]} position={[0, 1.2, 0]}>
        <meshStandardMaterial color="#4a90e2" />
      </Cylinder>

      {/* Arms */}
      <Cylinder args={[0.04, 0.04, 0.6]} position={[-0.4, 1.4, 0]} rotation={[0, 0, Math.PI / 6]}>
        <meshStandardMaterial color="#ffdbac" />
      </Cylinder>
      <Cylinder args={[0.04, 0.04, 0.6]} position={[0.4, 1.4, 0]} rotation={[0, 0, -Math.PI / 6]}>
        <meshStandardMaterial color="#ffdbac" />
      </Cylinder>

      {/* Legs */}
      <Cylinder args={[0.06, 0.06, 0.7]} position={[-0.15, 0.45, 0]}>
        <meshStandardMaterial color="#2c3e50" />
      </Cylinder>
      <Cylinder args={[0.06, 0.06, 0.7]} position={[0.15, 0.45, 0]}>
        <meshStandardMaterial color="#2c3e50" />
      </Cylinder>

      {/* Feet */}
      <Box args={[0.2, 0.05, 0.3]} position={[-0.15, 0.05, 0.1]}>
        <meshStandardMaterial color="#8b4513" />
      </Box>
      <Box args={[0.2, 0.05, 0.3]} position={[0.15, 0.05, 0.1]}>
        <meshStandardMaterial color="#8b4513" />
      </Box>
    </group>
  )
}

// Room Component
function Room() {
  return (
    <group>
      {/* Floor */}
      <Box args={[10, 0.1, 10]} position={[0, -0.05, 0]}>
        <meshStandardMaterial color="#8b7355" />
      </Box>

      {/* Walls */}
      <Box args={[10, 5, 0.1]} position={[0, 2.5, -5]}>
        <meshStandardMaterial color="#f0f0f0" />
      </Box>
      <Box args={[10, 5, 0.1]} position={[0, 2.5, 5]}>
        <meshStandardMaterial color="#f0f0f0" />
      </Box>
      <Box args={[0.1, 5, 10]} position={[-5, 2.5, 0]}>
        <meshStandardMaterial color="#e8e8e8" />
      </Box>
      <Box args={[0.1, 5, 10]} position={[5, 2.5, 0]}>
        <meshStandardMaterial color="#e8e8e8" />
      </Box>

      {/* Ceiling */}
      <Box args={[10, 0.1, 10]} position={[0, 5, 0]}>
        <meshStandardMaterial color="#ffffff" />
      </Box>
    </group>
  )
}

// Multi-Camera Hook
function useMultiCamera() {
  const [position, setPosition] = useState({ x: 0, y: 0, z: 0 })
  const [rotation, setRotation] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [cameras, setCameras] = useState([])
  const [selectedCameraId, setSelectedCameraId] = useState('')
  const [cameraError, setCameraError] = useState('')
  const [cameraStreams, setCameraStreams] = useState({})
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const poseRef = useRef(null)
  const currentStreamRef = useRef(null)
  const multiVideoRefs = useRef({})

  const cameraRef = useRef(null)

  const setupCamera = useCallback(async (deviceId) => {
    try {
      console.log('🔧 Setting up camera with device ID:', deviceId)
      setCameraError('')
      setIsLoading(true)

      // Stop current stream if exists
      if (currentStreamRef.current) {
        console.log('🛑 Stopping current stream')
        currentStreamRef.current.getTracks().forEach(track => track.stop())
      }

      // Stop current camera if exists
      if (cameraRef.current) {
        console.log('🛑 Stopping current MediaPipe camera')
        cameraRef.current.stop()
      }

      console.log('📹 Requesting camera access for:', deviceId)
      let stream
      try {
        stream = await getUserMediaWithTimeout({
          video: {
            deviceId: { exact: deviceId },
            width: { ideal: 640 },
            height: { ideal: 480 },
            frameRate: { ideal: 30 }
          }
        }, 5000) // 5 second timeout for main camera
      } catch (exactError) {
        console.log('⚠️ Exact deviceId failed, trying ideal for main camera')
        stream = await getUserMediaWithTimeout({
          video: {
            deviceId: { ideal: deviceId },
            width: { ideal: 640 },
            height: { ideal: 480 },
            frameRate: { ideal: 30 }
          }
        }, 5000) // 5 second timeout
      }
      currentStreamRef.current = stream

      if (videoRef.current) {
        videoRef.current.srcObject = stream

        // Wait for video to be ready
        await new Promise((resolve) => {
          const handleLoadedData = () => {
            videoRef.current.removeEventListener('loadeddata', handleLoadedData)

            // Update canvas dimensions to match video
            if (canvasRef.current) {
              canvasRef.current.width = 640
              canvasRef.current.height = 480
            }

            resolve()
          }
          videoRef.current.addEventListener('loadeddata', handleLoadedData)
        })

        // Small delay to ensure video is fully loaded
        await new Promise(resolve => setTimeout(resolve, 100))

        // Create new camera instance
        const camera = new Camera(videoRef.current, {
          onFrame: async () => {
            if (poseRef.current && videoRef.current && videoRef.current.readyState >= 2) {
              await poseRef.current.send({ image: videoRef.current })
            }
          },
          width: 640,
          height: 480
        })

        cameraRef.current = camera
        camera.start()

        console.log('🚀 Camera successfully started with device:', deviceId)
        console.log('📺 Active video stream tracks:', currentStreamRef.current?.getTracks().map(t => ({ kind: t.kind, label: t.label, id: t.id })))
        setIsLoading(false)
      }
    } catch (error) {
      console.error('❌ Camera setup failed:', error.name, error.message)
      setCameraError(`Failed to access camera: ${error.name} - ${error.message}`)
      setIsLoading(false)
    }
  }, [setIsLoading, setCameraError])

  // Helper function to add timeout to getUserMedia
  const getUserMediaWithTimeout = (constraints, timeout = 5000) => {
    return Promise.race([
      navigator.mediaDevices.getUserMedia(constraints),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Camera access timeout')), timeout)
      )
    ])
  }

  // Function to start all camera streams for debugging
  const startAllCameraStreams = useCallback(async (cameraList) => {
    console.log('🎥 Starting all camera streams for debugging...')
    const streams = {}

    // Limit to maximum 4 cameras to prevent resource overload
    const limitedCameraList = cameraList.slice(0, 4)
    console.log(`📹 Processing ${limitedCameraList.length} of ${cameraList.length} cameras`)

    for (let i = 0; i < limitedCameraList.length; i++) {
      const camera = limitedCameraList[i]
      try {
        console.log('📹 Starting stream for:', camera.label)

        // Try with exact deviceId first, then fallback to ideal
        let stream
        try {
          stream = await getUserMediaWithTimeout({
            video: {
              deviceId: { exact: camera.deviceId },
              width: { ideal: 160 },
              height: { ideal: 120 },
              frameRate: { ideal: 15 }
            }
          }, 3000) // 3 second timeout
        } catch (exactError) {
          console.log('⚠️ Exact deviceId failed, trying ideal for:', camera.label)
          stream = await getUserMediaWithTimeout({
            video: {
              deviceId: { ideal: camera.deviceId },
              width: { ideal: 160 },
              height: { ideal: 120 },
              frameRate: { ideal: 15 }
            }
          }, 3000) // 3 second timeout
        }

        streams[camera.deviceId] = {
          stream,
          camera,
          active: true
        }
        console.log('✅ Stream started for:', camera.label)

        // Add delay between camera starts to prevent resource conflicts
        if (i < limitedCameraList.length - 1) {
          await new Promise(resolve => setTimeout(resolve, 500))
        }
      } catch (error) {
        console.error('❌ Failed to start stream for:', camera.label, error.name, error.message)
        streams[camera.deviceId] = {
          stream: null,
          camera,
          active: false,
          error: `${error.name}: ${error.message}`
        }
      }
    }

    setCameraStreams(streams)
    return streams
  }, [])

  // Effect 1: Camera enumeration and start all streams
  useEffect(() => {
    const enumerateCameras = async () => {
      try {
        console.log('🎥 Enumerating cameras...')
        const devices = await navigator.mediaDevices.enumerateDevices()
        const videoDevices = devices.filter(device => device.kind === 'videoinput')
        console.log('📹 Available cameras:', videoDevices.map(d => ({ id: d.deviceId, label: d.label })))
        setCameras(videoDevices)

        // Start all camera streams for debugging
        if (videoDevices.length > 0) {
          await startAllCameraStreams(videoDevices)
        }
      } catch (error) {
        console.error('❌ Error enumerating cameras:', error)
      }
    }

    enumerateCameras()
  }, [startAllCameraStreams])

  // Effect 2: Initial default camera setting (runs only when cameras are first loaded)
  const [hasSetInitialCamera, setHasSetInitialCamera] = useState(false)

  useEffect(() => {
    console.log('🔍 Checking for default camera setup. Cameras:', cameras.length, 'Selected:', selectedCameraId, 'HasSetInitial:', hasSetInitialCamera)

    if (cameras.length > 0 && selectedCameraId === '' && !hasSetInitialCamera) {
      const defaultCamera = cameras[0]
      if (defaultCamera) {
        console.log('🎯 Setting default camera:', { id: defaultCamera.deviceId, label: defaultCamera.label })
        setSelectedCameraId(defaultCamera.deviceId)
        setHasSetInitialCamera(true)
      }
    } else {
      console.log('⏭️ Skipping default camera setup - cameras:', cameras.length, 'selectedCameraId:', selectedCameraId, 'hasSetInitial:', hasSetInitialCamera)
    }
  }, [cameras, hasSetInitialCamera])

  // Separate useEffect for MediaPipe setup (runs only once)
  useEffect(() => {
    const setupMediaPipe = async () => {
      try {
        // Initialize MediaPipe Pose
        const pose = new Pose({
          locateFile: (file) => {
            return `https://cdn.jsdelivr.net/npm/@mediapipe/pose/${file}`
          }
        })

        pose.setOptions({
          modelComplexity: 1,
          smoothLandmarks: true,
          enableSegmentation: false,
          smoothSegmentation: true,
          minDetectionConfidence: 0.5,
          minTrackingConfidence: 0.5
        })

        pose.onResults((results) => {
          const canvas = canvasRef.current
          if (canvas && results.poseLandmarks) {
            // Ensure canvas dimensions are set
            if (canvas.width !== 640 || canvas.height !== 480) {
              canvas.width = 640
              canvas.height = 480
            }

            const ctx = canvas.getContext('2d')
            ctx.clearRect(0, 0, canvas.width, canvas.height)

            // Draw video frame
            if (videoRef.current && videoRef.current.readyState >= 2) {
              ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height)
            }

            // Draw landmarks and connections
            drawLandmarks(ctx, results.poseLandmarks)
            drawConnections(ctx, results.poseLandmarks)

            // Calculate position and rotation from pose
            const landmarks = results.poseLandmarks
            const leftShoulder = landmarks[11]
            const rightShoulder = landmarks[12]
            const nose = landmarks[0]

            if (leftShoulder && rightShoulder && nose) {
              // Calculate center position
              const centerX = (leftShoulder.x + rightShoulder.x) / 2
              const centerY = (leftShoulder.y + rightShoulder.y) / 2
              const centerZ = (leftShoulder.z + rightShoulder.z) / 2

              // Map to 3D space - position model inside the room
              const x = (centerX - 0.5) * 8  // Scale to fit within room width
              const y = (1 - centerY) * 4    // Flip Y and scale to room height (0-4)
              const z = centerZ * 3           // Reduce Z depth to keep model in room

              setPosition({ x, y, z })

              // Calculate rotation based on shoulder orientation
              const shoulderAngle = Math.atan2(
                rightShoulder.y - leftShoulder.y,
                rightShoulder.x - leftShoulder.x
              )

              setRotation(shoulderAngle)
            }
          }
        })

        poseRef.current = pose
        setIsLoading(false)
      } catch (error) {
        console.error('Error setting up MediaPipe:', error)
        setIsLoading(false)
      }
    }

    const drawLandmarks = (ctx, landmarks) => {
      landmarks.forEach((landmark, index) => {
        if (landmark.visibility > 0.5) {
          ctx.beginPath()
          ctx.arc(
            landmark.x * ctx.canvas.width,
            landmark.y * ctx.canvas.height,
            3,
            0,
            2 * Math.PI
          )
          ctx.fillStyle = '#ff0000'
          ctx.fill()
        }
      })
    }

    const drawConnections = (ctx, landmarks) => {
      const connections = [
        [11, 12], // shoulders
        [11, 13], [13, 15], // left arm
        [12, 14], [14, 16], // right arm
        [11, 23], [12, 24], // torso
        [23, 24], // hips
        [23, 25], [25, 27], // left leg
        [24, 26], [26, 28], // right leg
      ]

      connections.forEach(([start, end]) => {
        const startLandmark = landmarks[start]
        const endLandmark = landmarks[end]

        if (startLandmark && endLandmark &&
          startLandmark.visibility > 0.5 && endLandmark.visibility > 0.5) {
          ctx.beginPath()
          ctx.moveTo(
            startLandmark.x * ctx.canvas.width,
            startLandmark.y * ctx.canvas.height
          )
          ctx.lineTo(
            endLandmark.x * ctx.canvas.width,
            endLandmark.y * ctx.canvas.height
          )
          ctx.lineWidth = 2
          ctx.strokeStyle = '#00ff00'
          ctx.stroke()
        }
      })
    }

    setupMediaPipe()

    return () => {
      if (currentStreamRef.current) {
        currentStreamRef.current.getTracks().forEach(track => track.stop())
      }
      if (cameraRef.current) {
        cameraRef.current.stop()
      }
    }
  }, [])

  // Effect 3: Camera setup when selectedCameraId changes
  useEffect(() => {
    console.log('🔄 Camera selection changed:', selectedCameraId)
    if (selectedCameraId && poseRef.current) {
      console.log('✅ Setting up camera with ID:', selectedCameraId)
      setupCamera(selectedCameraId)
    } else {
      console.log('⏸️ Skipping camera setup - selectedCameraId:', selectedCameraId, 'poseRef.current:', !!poseRef.current)
    }
  }, [selectedCameraId, setupCamera])

  const switchCamera = useCallback(async (deviceId) => {
    console.log('🔀 User switching to camera:', deviceId)
    console.log('📊 Current selectedCameraId before switch:', selectedCameraId)
    setSelectedCameraId(deviceId)
    console.log('📝 setSelectedCameraId called with:', deviceId)
  }, [selectedCameraId])

  return { position, rotation, videoRef, canvasRef, isLoading, cameras, selectedCameraId, switchCamera, cameraError, cameraStreams, multiVideoRefs }
}

function App() {
  const { position, rotation, videoRef, canvasRef, isLoading, cameras, selectedCameraId, switchCamera, cameraError, cameraStreams, multiVideoRefs } = useMultiCamera()

  return (
    <div style={{ width: '100vw', height: '100vh', position: 'relative' }}>
      {/* Hidden video element */}
      <video
        ref={videoRef}
        style={{ display: 'none' }}
        autoPlay
        muted
        playsInline
      />

      {/* Camera Selection */}
      <div style={{
        position: 'absolute',
        top: 10,
        left: 10,
        background: 'rgba(0,0,0,0.8)',
        color: 'white',
        padding: '10px',
        borderRadius: '8px',
        zIndex: 15,
        minWidth: '200px'
      }}>
        <h4 style={{ margin: '0 0 10px 0', fontSize: '14px' }}>Camera Selection:</h4>
        <select
          value={selectedCameraId}
          onChange={(e) => switchCamera(e.target.value)}
          style={{
            width: '100%',
            padding: '5px',
            marginBottom: '5px',
            borderRadius: '4px',
            border: 'none'
          }}
        >
          {cameras.map((camera, index) => (
            <option key={camera.deviceId} value={camera.deviceId}>
              {camera.label || `Camera ${index + 1}`}
            </option>
          ))}
        </select>
        {cameraError && (
          <div style={{ color: '#ff6b6b', fontSize: '12px', marginTop: '5px' }}>
            {cameraError}
          </div>
        )}
      </div>

      {/* Debug canvas */}
      <canvas
        ref={canvasRef}
        style={{
          position: 'absolute',
          top: 10,
          left: 230,
          width: 320,
          height: 240,
          border: '1px solid #ccc',
          zIndex: 10,
          transform: 'scaleX(-1)' // Mirror the video
        }}
      />

      {/* Multi-Camera Debug Panel */}
      <div style={{
        position: 'absolute',
        top: 10,
        right: 320,
        background: 'rgba(0,0,0,0.9)',
        color: 'white',
        padding: '15px',
        borderRadius: '8px',
        zIndex: 15,
        maxWidth: '600px',
        maxHeight: '80vh',
        overflow: 'auto'
      }}>
        <h4 style={{ margin: '0 0 15px 0', fontSize: '16px' }}>All Camera Feeds (Debug Mode):</h4>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '10px'
        }}>
          {Object.entries(cameraStreams).map(([deviceId, streamData]) => (
            <div key={deviceId} style={{
              border: selectedCameraId === deviceId ? '3px solid #00ff00' : '1px solid #666',
              borderRadius: '8px',
              padding: '8px',
              background: streamData.active ? 'rgba(0,50,0,0.3)' : 'rgba(50,0,0,0.3)'
            }}>
              <div style={{ fontSize: '12px', marginBottom: '5px', wordBreak: 'break-word' }}>
                {streamData.camera.label || `Camera ${deviceId.slice(-4)}`}
              </div>
              {streamData.active && streamData.stream ? (
                <video
                  ref={(el) => {
                    if (el && streamData.stream && el.srcObject !== streamData.stream) {
                      el.srcObject = streamData.stream
                      multiVideoRefs.current[deviceId] = el
                    }
                  }}
                  autoPlay
                  muted
                  playsInline
                  style={{
                    width: '100%',
                    height: '120px',
                    objectFit: 'cover',
                    borderRadius: '4px',
                    transform: 'scaleX(-1)'
                  }}
                />
              ) : (
                <div style={{
                  width: '100%',
                  height: '120px',
                  background: '#333',
                  borderRadius: '4px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '10px',
                  color: '#ff6b6b'
                }}>
                  {streamData.error || 'Failed to load'}
                </div>
              )}
              <div style={{ fontSize: '10px', marginTop: '5px', opacity: 0.7 }}>
                Status: {streamData.active ? '🟢 Active' : '🔴 Inactive'}
                {selectedCameraId === deviceId && ' (Selected for MediaPipe)'}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Loading indicator */}
      {isLoading && (
        <div style={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          background: 'rgba(0,0,0,0.8)',
          color: 'white',
          padding: '20px',
          borderRadius: '10px',
          zIndex: 20
        }}>
          Loading MediaPipe model...
        </div>
      )}

      {/* 3D Scene */}
      <Canvas
        camera={{ position: [0, 3, 8], fov: 60 }}
        style={{ background: '#87ceeb' }}
      >
        <Suspense fallback={null}>
          {/* Lighting */}
          <ambientLight intensity={0.4} />
          <pointLight position={[0, 4, 0]} intensity={0.8} />
          <directionalLight
            position={[5, 5, 5]}
            intensity={0.6}
            castShadow
            shadow-mapSize-width={2048}
            shadow-mapSize-height={2048}
          />

          {/* Room */}
          <Room />

          {/* Stick Figure */}
          <StickFigure position={position} rotation={rotation} />

          {/* Camera Controls */}
          <OrbitControls
            enablePan={true}
            enableZoom={true}
            enableRotate={true}
            minDistance={3}
            maxDistance={15}
            maxPolarAngle={Math.PI / 2}
          />
        </Suspense>
      </Canvas>

      {/* Instructions */}
      <div style={{
        position: 'absolute',
        top: 10,
        right: 10,
        background: 'rgba(0,0,0,0.7)',
        color: 'white',
        padding: '15px',
        borderRadius: '8px',
        fontSize: '14px',
        maxWidth: '300px'
      }}>
        <h3 style={{ margin: '0 0 10px 0' }}>Controls:</h3>
        <p style={{ margin: '5px 0' }}>• Move left/right to move character sideways</p>
        <p style={{ margin: '5px 0' }}>• Move closer/farther to move character forward/back</p>
        <p style={{ margin: '5px 0' }}>• Tilt shoulders to rotate character</p>
        <p style={{ margin: '5px 0' }}>• Use mouse to orbit around the room</p>
        <p style={{ margin: '5px 0', fontSize: '12px', opacity: 0.8 }}>Red dots: keypoints, Green lines: skeleton</p>
      </div>
    </div>
  )
}

export default App
