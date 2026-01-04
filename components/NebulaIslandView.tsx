import React, { useEffect, useMemo, useRef, useState } from 'react';
import Globe, { GlobeMethods } from 'react-globe.gl';
import * as THREE from 'three';
import { User, JournalEntry, MoodType } from '../types';
import { MOOD_COLORS } from '../constants';
import { createMoodTexture } from './EmotionGallery';

interface NebulaIslandViewProps {
  users: User[]; // [currentUser, matchedUser?]
  currentUser: User;
  onEntryClick: (entry: JournalEntry) => void;
}

// --- Enhanced Resonance Connection Line (The Glowing Bridge) ---
const ResonanceConnection = () => (
  // Updated: Added 'rotate-90 md:rotate-0' to handle vertical alignment on mobile
  <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-full max-w-[900px] h-[400px] pointer-events-none z-0 flex items-center justify-center rotate-90 md:rotate-0">
     <svg width="100%" height="100%" viewBox="0 0 900 400" overflow="visible">
        <defs>
          <filter id="glow-white" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="3" result="coloredBlur"/>
              <feMerge>
                  <feMergeNode in="coloredBlur"/>
                  <feMergeNode in="SourceGraphic"/>
              </feMerge>
          </filter>
        </defs>

        {/* S-Shaped Dashed Line 
            M 120,200: Start point (Left Sphere Center approx)
            C 350,50: Control point 1 (Pull Up)
            550,350: Control point 2 (Pull Down)
            780,200: End point (Right Sphere Center approx)
        */}
        <path 
          d="M 120,200 C 350,50 550,350 780,200" 
          fill="none" 
          stroke="white" 
          strokeWidth="2"
          strokeDasharray="10, 15" // Dashed line pattern
          strokeLinecap="round"
          filter="url(#glow-white)"
          className="opacity-90"
        >
           {/* Flowing animation for the dashes */}
           <animate attributeName="stroke-dashoffset" from="25" to="0" dur="1s" repeatCount="indefinite" />
        </path>

        {/* Optional: Add a subtle secondary glow line for depth */}
        <path 
          d="M 120,200 C 350,50 550,350 780,200" 
          fill="none" 
          stroke="rgba(255,255,255,0.3)" 
          strokeWidth="6"
          strokeLinecap="round"
          filter="url(#glow-white)"
          className="blur-sm"
        />
     </svg>
  </div>
);

// --- Individual Sphere Component ---
const NebulaSphere = ({ 
    user, 
    isCurrentUser, 
    onEntryClick,
    delay = 0,
    size, // Receive size from parent
    syncedAltitude,
    onZoomChange
}: { 
    user: User, 
    isCurrentUser: boolean,
    onEntryClick: (entry: JournalEntry) => void,
    delay?: number,
    size: number,
    syncedAltitude?: number,
    onZoomChange?: (alt: number) => void
}) => {
    const globeRef = useRef<GlobeMethods | undefined>(undefined);
    const textureCache = useRef<Record<string, THREE.CanvasTexture>>({});
    
    // Cleanup textures
    useEffect(() => {
        return () => {
            Object.values(textureCache.current).forEach((t) => (t as THREE.CanvasTexture).dispose());
        };
    }, []);

    // --- SYNCHRONIZED ZOOM LOGIC ---
    useEffect(() => {
        if (globeRef.current && syncedAltitude !== undefined) {
            const currentPOV = globeRef.current.pointOfView();
            // Only update if difference is significant to prevent loops/jitters
            // 0.05 is a small enough threshold for altitude (usually ranges 0.1 to 3.0+)
            if (Math.abs(currentPOV.altitude - syncedAltitude) > 0.05) {
                globeRef.current.pointOfView({ 
                    lat: currentPOV.lat, 
                    lng: currentPOV.lng, 
                    altitude: syncedAltitude 
                });
            }
        }
    }, [syncedAltitude]);

    // --- PARTICLE GENERATION & DISTRIBUTION ---
    const visibleEntries = useMemo(() => {
        const MAX_PARTICLES = 50; 
        const entriesToShow = user.entries.slice(0, MAX_PARTICLES);
        const count = entriesToShow.length;
        
        // Fibonacci Sphere Algorithm Variables
        // This ensures perfectly even spacing around the sphere
        const goldenRatio = (1 + Math.sqrt(5)) / 2;

        return entriesToShow.map((e, i) => {
            // Calculate evenly distributed position
            const i2 = i + 0.5;
            const phi = Math.acos(1 - 2 * i2 / count);
            const theta = 2 * Math.PI * i2 / goldenRatio;

            // Convert spherical coords to lat/lng
            const lat = 90 - (phi * 180 / Math.PI);
            const lng = (theta * 180 / Math.PI) % 360;

            return {
                ...e,
                // Use calculated evenly distributed coordinates + tiny jitter for organic feel
                lat: lat + (Math.random() - 0.5) * 5, 
                lng: lng + (Math.random() - 0.5) * 5,
                // Increase altitude variance for better 3D separation and easier clicking
                alt: 0.25 + Math.random() * 0.15 
            };
        });
    }, [user]);

    // Material for the Sphere (Ghostly Planet Core)
    const sphereMaterial = useMemo(() => new THREE.MeshPhongMaterial({
        color: user.color,
        transparent: true,
        opacity: 0.1, // Slightly more visible core
        side: THREE.DoubleSide,
        shininess: 50,
        emissive: new THREE.Color(user.color),
        emissiveIntensity: 0.1,
        depthWrite: false
    }), [user.color]);

    // Particle Renderer
    const particleObject = (d: any) => {
        const entry = d as JournalEntry;
        const isPrivateAndOthers = !entry.isPublic && !isCurrentUser;

        const moodKey = entry.moods.sort().join('-') + entry.visuals.shape + (isPrivateAndOthers ? '-locked' : '');
        
        if (!textureCache.current[moodKey]) {
            textureCache.current[moodKey] = createMoodTexture(entry.moods, entry.visuals);
        }
        
        const material = new THREE.SpriteMaterial({
            map: textureCache.current[moodKey],
            transparent: true,
            opacity: 0.9, 
            depthWrite: false,
            blending: THREE.AdditiveBlending 
        });

        if (isPrivateAndOthers) {
            material.opacity = 0.3;          
            material.color = new THREE.Color(0x555555); 
            material.blending = THREE.NormalBlending;   
        }

        const sprite = new THREE.Sprite(material);
        
        // Large scale for easier visibility and clicking
        const scale = 12 + Math.random() * 6; 
        sprite.scale.set(scale, scale, 1); 
        
        if (entry.visuals.shape !== 'smooth' && !isPrivateAndOthers) {
             material.rotation = Math.random() * Math.PI * 2;
        }

        return sprite;
    };

    return (
        <div 
          className="relative group transition-all duration-1000 flex items-center justify-center"
          style={{ 
              width: size, 
              height: size,
              animation: `float 6s ease-in-out infinite`,
              animationDelay: `${delay}s`
          }}
        >
            <style>{`
                @keyframes float {
                    0%, 100% { transform: translateY(0px); }
                    50% { transform: translateY(-20px); }
                }
                @keyframes pulse-glow {
                    0%, 100% { opacity: 0.3; transform: scale(1); }
                    50% { opacity: 0.6; transform: scale(1.1); }
                }
            `}</style>

            {/* Title - Floating above */}
            <div className="absolute -top-16 left-1/2 -translate-x-1/2 z-10 text-center pointer-events-none w-full px-2">
                <h3 className="text-xl md:text-2xl font-bold tracking-[0.2em] uppercase text-transparent bg-clip-text bg-gradient-to-b from-white to-white/40 drop-shadow-[0_0_10px_rgba(255,255,255,0.5)] truncate">
                   {isCurrentUser ? 'Your Nebula' : user.name}
                </h3>
            </div>

            {/* Atmosphere Glow (Backdrop) */}
            <div 
                className="absolute inset-0 rounded-full blur-3xl pointer-events-none"
                style={{ 
                    background: `radial-gradient(circle at 50% 50%, ${user.color}, transparent 70%)`,
                    animation: 'pulse-glow 4s ease-in-out infinite',
                    animationDelay: `${delay}s`
                }}
            ></div>

            <Globe
                ref={globeRef}
                width={size}
                height={size}
                backgroundColor="rgba(0,0,0,0)"
                globeMaterial={sphereMaterial}
                globeImageUrl={null}
                
                // Interaction
                enablePointerInteraction={true} 
                onZoom={(pov) => {
                    if (onZoomChange) {
                        onZoomChange(pov.altitude);
                    }
                }}

                // TUNED: Interaction Sensitivity & Zoom Limits
                onGlobeReady={() => {
                    if (globeRef.current) {
                        const controls = globeRef.current.controls();
                        controls.minDistance = 180;
                        controls.maxDistance = 600;
                        controls.enableDamping = true;
                        
                        // Interaction improvements
                        controls.dampingFactor = 0.1; // Smoother stop
                        controls.rotateSpeed = 1.0;   // More responsive rotation
                        controls.zoomSpeed = 1.2;
                    }
                }}
                
                customLayerData={visibleEntries}
                customThreeObject={particleObject}
                customThreeObjectUpdate={(obj: any, d: any) => {
                     const entry = d as JournalEntry;
                     const isPrivateAndOthers = !entry.isPublic && !isCurrentUser;

                     // --- DRIFTING LOGIC ---
                     if (globeRef.current) {
                        const t = Date.now() * 0.001;
                        const { speed } = entry.visuals;

                        // Drift longitude (orbit around the sphere)
                        const driftLng = d.lng + (t * speed * 3); 
                        
                        // Meander latitude (wave pattern)
                        const driftLat = d.lat + Math.sin(t * 0.5 + d.lng * 0.1) * 3;
                        
                        // Pulse altitude (breathing)
                        const pulseAlt = d.alt + Math.sin(t * 1.5 + d.lat) * 0.05;

                        // Update Position
                        const coords = globeRef.current.getCoords(driftLat, driftLng, pulseAlt);
                        obj.position.set(coords.x, coords.y, coords.z);
                     }

                     if (isPrivateAndOthers) {
                         return; // Static look for private
                     }
                     
                     // Animation: Pulse Scale
                     const t = Date.now() * 0.001;
                     const { speed, shape } = entry.visuals;
                     const dynamicScale = 14 + Math.sin(t * speed * 2) * 3;
                     obj.scale.set(dynamicScale, dynamicScale, 1);

                     // Animation: Rotation
                     if (shape !== 'smooth') {
                         (obj.material as THREE.SpriteMaterial).rotation += 0.005 * speed;
                     }
                }}
                
                onCustomLayerClick={(d: any) => {
                    const entry = d as JournalEntry;
                    onEntryClick(entry);
                }}
                
                onCustomLayerHover={(d: any) => {
                     const entry = d as JournalEntry;
                     const isLocked = entry && !entry.isPublic && !isCurrentUser;
                     // Only change cursor if actually hovering a node
                     document.body.style.cursor = entry ? (isLocked ? 'not-allowed' : 'pointer') : 'grab';
                }}
                
                customLayerLabel={(d: any) => {
                    const entry = d as JournalEntry;
                    const isLocked = !entry.isPublic && !isCurrentUser;
                    
                    if (isLocked) {
                        return `
                        <div style="background: rgba(10,10,15,0.95); color: #888; padding: 8px 12px; border-radius: 8px; font-size: 11px; font-family: 'Space Grotesk', sans-serif; border: 1px solid rgba(255,255,255,0.1); backdrop-filter: blur(4px); box-shadow: 0 4px 12px rgba(0,0,0,0.5);">
                           <div style="display:flex; align-items:center; margin-bottom:2px;">
                               <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="margin-right:6px"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>
                               <span style="font-weight:600; letter-spacing:1px;">LOCKED</span>
                           </div>
                           <div style="opacity:0.6;">Private Memory</div>
                        </div>`;
                    }
                    
                    return `
                    <div style="background: rgba(0,0,0,0.8); color: white; padding: 6px 10px; border-radius: 6px; font-size: 11px; font-family: 'Space Grotesk', sans-serif; border: 1px solid ${MOOD_COLORS[entry.moods[0]]}; box-shadow: 0 0 10px ${MOOD_COLORS[entry.moods[0]]}40;">
                        <span style="color:${MOOD_COLORS[entry.moods[0]] || 'white'}; font-size:14px; line-height:1;">●</span> 
                        <span style="font-weight:500; text-transform:uppercase; letter-spacing:0.05em; margin-left:4px;">${entry.moods[0]}</span>
                    </div>`;
                }}
            />
        </div>
    );
};

// --- Main View Component ---
const NebulaIslandView: React.FC<NebulaIslandViewProps> = ({ users, currentUser, onEntryClick }) => {
  const isMatchMode = users.length > 1;
  const [sphereSize, setSphereSize] = useState(300);
  
  // Shared altitude for synchronized zooming (starts at default ~2.5)
  const [sharedAltitude, setSharedAltitude] = useState(2.5);

  // Intelligent Sizing Logic to maximize canvas and prevent clipping
  useEffect(() => {
    const updateSize = () => {
        const w = window.innerWidth;
        const h = window.innerHeight;
        const isMobile = w < 768;

        if (isMobile) {
            if (isMatchMode) {
                 // Mobile Match: Stacked vertically. 
                 // We must ensure two spheres fit in the height (minus UI overhead)
                 // Estimate UI overhead ~150px (header, etc)
                 const heightAvailable = (h - 150) / 2;
                 const widthAvailable = w - 32;
                 // Pick the smaller dimension to keep it square and fitting
                 setSphereSize(Math.min(heightAvailable, widthAvailable, 450));
            } else {
                 // Mobile Single: Max width
                 setSphereSize(Math.min(w - 32, 500));
            }
        } else {
            // Desktop
            if (isMatchMode) {
                 // Desktop Match: Side by side
                 // Fit 2 spheres in width with gap
                 const widthAvailable = (w - 120) / 2; // 120 for gaps/padding
                 const heightAvailable = h - 200;
                 setSphereSize(Math.min(widthAvailable, heightAvailable, 700));
            } else {
                 // Desktop Single: Maximize
                 const heightAvailable = h - 150;
                 setSphereSize(Math.min(w * 0.7, heightAvailable, 900));
            }
        }
    };

    window.addEventListener('resize', updateSize);
    updateSize(); // Initial calc
    return () => window.removeEventListener('resize', updateSize);
  }, [isMatchMode]);

  return (
    <div className="flex-1 relative flex items-center justify-center perspective-[1000px] w-full h-full overflow-hidden">
        
        {/* Glowing Resonance Line (Only in Match Mode) */}
        {isMatchMode && <ResonanceConnection />}

        <div className={`flex flex-col md:flex-row items-center justify-center relative z-10 transition-all duration-1000 ${isMatchMode ? 'gap-8 md:gap-32 mt-4 md:mt-0' : ''}`}>
            {users.map((user, idx) => (
                <div 
                    key={user.id} 
                    className={`relative transition-all duration-1000 ${isMatchMode ? (idx === 0 ? 'order-1' : 'order-2') : ''}`}
                >
                    <NebulaSphere 
                        user={user} 
                        isCurrentUser={user.id === currentUser.id}
                        onEntryClick={onEntryClick}
                        delay={idx * 1.5}
                        size={sphereSize} // Pass dynamic size
                        // Only sync altitude in match mode to keep resonance visual aligned
                        syncedAltitude={isMatchMode ? sharedAltitude : undefined}
                        onZoomChange={isMatchMode ? setSharedAltitude : undefined}
                    />
                </div>
            ))}
        </div>
    </div>
  );
};

export default NebulaIslandView;