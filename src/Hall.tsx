import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  Environment,
  useGLTF,
  useTexture,
  useEnvironment,
} from "@react-three/drei";
import * as T from "three";
import { Suspense, useEffect, useMemo, useRef } from "react";
import {
  ids,
  colors,
  players,
  money,
  standings,
  type View,
  type Team,
} from "../shared/game";
const assets = ["desk", "podium", "gavel", "cup"].map((x) => "/" + x + ".glb");
for (const path of assets) useGLTF.preload(path, false, true);
const pts = ids.map((_, i) => {
  const f = (i - 4.5) / 4.5;
  return new T.Vector3(
    11.52 * f - 1.5 * f * (1 - f * f),
    0,
    -2.7 + 6.58 * Math.sqrt(1 - f * f),
  );
});
function Batch({
  geo,
  mat,
  trans,
  shadow = false,
}: {
  geo: T.BufferGeometry;
  mat: T.Material;
  trans: T.Matrix4[];
  shadow?: boolean;
}) {
  const mesh = useMemo(() => {
    const m = new T.InstancedMesh(geo, mat, trans.length);
    trans.forEach((a, i) => m.setMatrixAt(i, a));
    m.castShadow = m.receiveShadow = shadow;
    m.computeBoundingSphere();
    return m;
  }, [geo, mat, trans]);
  useEffect(
    () => () => {
      mesh.dispose();
    },
    [mesh],
  );
  return <primitive object={mesh} />;
}
function Furniture() {
  const desk = useGLTF(assets[0], false, true);
  const pieces = useMemo(() => {
    const a: T.Mesh[] = [];
    desk.scene.updateMatrixWorld(true);
    desk.scene.traverse((m) => {
      if (m instanceof T.Mesh) a.push(m);
    });
    return a.map((m) => ({
      geo: m.geometry,
      mat: m.material as T.Material,
      trans: pts.map((p) =>
        new T.Matrix4().makeTranslation(p.x, p.y, p.z).multiply(m.matrixWorld),
      ),
    }));
  }, [desk]);
  return (
    <>
      {pieces.map((p, i) => (
        <Batch key={i} {...p} shadow />
      ))}
    </>
  );
}
function Architecture() {
  const parts = useMemo(() => {
    const row = (count: number, f: (i: number) => number[]) =>
      Array.from({ length: count }, (_, i) => {
        const [x, y, z, w, h, d] = f(i);
        return new T.Matrix4().makeScale(w, h, d).setPosition(x, y, z);
      });
    const geo = new T.BoxGeometry(),
      beam = new T.CylinderGeometry(0.04, 1.6, 10, 24, 1, true);
    return [
      {
        geo,
        mat: new T.MeshStandardMaterial({
          color: "#213656",
          metalness: 0.55,
          roughness: 0.4,
        }),
        trans: row(66, (i) => [(i - 32.5) * 0.42, 4.2, -6.2, 0.33, 9, 0.44]),
      },
      {
        geo,
        mat: new T.MeshBasicMaterial({ color: "#cf9854" }),
        trans: row(66, (i) => [
          (i - 32.5) * 0.42,
          4.25,
          -5.961,
          0.027,
          7.1 + 0.9 * Math.sin(i * 0.4),
          0.03,
        ]),
      },
      {
        geo,
        mat: new T.MeshBasicMaterial({ color: "#70caff" }),
        trans: row(26, (i) => [
          i % 2 ? 9.7 : -9.7,
          0.07,
          Math.floor(i / 2) - 6,
          0.43,
          0.05,
          0.08,
        ]),
      },
      {
        geo,
        mat: new T.MeshBasicMaterial({ color: "#f8d69d" }),
        trans: row(30, (i) => [
          (i - 14.5) * 0.83,
          7.42,
          -5.65,
          0.13,
          0.12,
          0.17,
        ]),
      },
      {
        geo: beam,
        mat: new T.MeshBasicMaterial({
          color: "#629eff",
          opacity: 0.052,
          transparent: true,
          depthWrite: false,
          blending: T.AdditiveBlending,
        }),
        trans: row(6, (i) => [(i - 2.5) * 3.6, 4, -4, 1, 0.81, 1]),
      },
    ];
  }, []);
  useEffect(
    () => () => {
      parts.forEach((x) => {
        x.geo.dispose();
        x.mat.dispose();
      });
    },
    [parts],
  );
  return (
    <>
      {parts.map((p, i) => (
        <Batch key={i} {...p} />
      ))}
      <mesh position={[0, -0.08, 0]} receiveShadow>
        <cylinderGeometry args={[19, 19, 0.16, 96]} />
        <meshStandardMaterial
          color="#0a1828"
          roughness={0.65}
          metalness={0.12}
          envMapIntensity={0.09}
        />
      </mesh>
      {[0.26, 0.43, 0.54].map((h, i) => (
        <group key={i} position={[0, h / 2, -3.45]}>
          <mesh receiveShadow>
            <cylinderGeometry args={[3.5 - i * 0.35, 3.5 - i * 0.35, h, 80]} />
            <meshStandardMaterial color="#17233c" />
          </mesh>
          <mesh position={[0, h / 2, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[3.49 - i * 0.35, 0.028, 8, 96]} />
            <meshBasicMaterial color={i === 1 ? "#5be2ff" : "#ffd58a"} />
          </mesh>
        </group>
      ))}
    </>
  );
}
function tex(
  w: number,
  h: number,
  paint: (c: CanvasRenderingContext2D) => void,
) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  paint(canvas.getContext("2d")!);
  const t = new T.CanvasTexture(canvas);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function badge(
  t: Team,
  nick: string,
  n: number,
  hot: boolean,
  paddle: boolean,
) {
  return tex(512, paddle ? 512 : 184, (c) => {
    const color = colors[t],
      h = c.canvas.height;
    c.fillStyle = hot ? color : "#071429";
    c.strokeStyle = color;
    c.lineWidth = 14;
    c.beginPath();
    c.roundRect(7, 7, 498, h - 14, paddle ? 245 : 24);
    c.fill();
    c.stroke();
    c.textAlign = "center";
    c.fillStyle = hot ? "#071429" : color;
    c.font = "900 " + (paddle ? 142 : 66) + "px Arial";
    c.fillText(t, 256, paddle ? 236 : 74, 400);
    c.fillStyle = hot ? "#071429" : "#ffffff";
    c.font = "bold " + (paddle ? 62 : 49) + "px Arial";
    c.fillText(nick, 256, paddle ? 325 : 129, paddle ? 385 : 466);
    c.font = "bold 30px Arial";
    c.fillText(n + " PLAYERS", 256, paddle ? 383 : 168, 340);
  });
}
function Desk({ v, t, i }: { v: View; t: Team; i: number }) {
  const s = v.seats[t],
    hot = v.leader === t && ["Bidding", "Duel", "Sold"].includes(v.phase);
  const maps = useMemo(
    () => [false, true].map((p) => badge(t, s.nick, s.squad.length, hot, p)),
    [s.nick, s.squad.length, hot, t],
  );
  useEffect(() => () => maps.forEach((m) => m.dispose()), [maps]);
  const arm = useRef<T.Group>(null!);
  useFrame(({ camera }, dt) => {
    const a = arm.current;
    a.position.y = T.MathUtils.damp(a.position.y, hot ? 2.48 : 1.35, 10, dt);
    a.quaternion.copy(camera.quaternion);
    const stick = a.children[0];
    stick.scale.y = a.position.y - 0.94;
    stick.position.y = -(a.position.y - 0.94) / 2;
  });
  return (
    <group position={pts[i]}>
      <mesh position={[0, 0.56, 0.89]} rotation={[-0.24, 0, 0]}>
        <planeGeometry args={[1.74, 0.64]} />
        <meshBasicMaterial map={maps[0]} transparent toneMapped={false} />
      </mesh>
      <group ref={arm} position={[0.48, 1.28, -0.12]}>
        <mesh position={[0, -0.35, 0]}>
          <cylinderGeometry args={[0.022, 0.03, 1, 8]} />
          <meshStandardMaterial color="#ffce64" />
        </mesh>
        <mesh scale={hot ? 1.13 : 0.69}>
          <planeGeometry />
          <meshBasicMaterial
            transparent
            map={maps[1]}
            toneMapped={false}
            alphaTest={0.25}
          />
        </mesh>
      </group>
    </group>
  );
}
function Board({ v }: { v: View }) {
  const img = useTexture("/roles.png"),
    p = players[v.pid],
    final = v.phase === "Final",
    win = final ? standings(v)[0] : null;
  const map = useMemo(
    () =>
      tex(1536, 598, (c) => {
        const g = c.createLinearGradient(0, 0, 1536, 598);
        g.addColorStop(0, "#162d53");
        g.addColorStop(1, "#060f22");
        c.fillStyle = g;
        c.fillRect(0, 0, 1536, 598);
        c.lineWidth = 9;
        c.strokeStyle = "#75ebff";
        c.strokeRect(6, 6, 1524, 586);
        let x = 63;
        if (p && !win) {
          const a = ["BAT", "BOWL", "WK", "AR"].indexOf(p.role),
            im = img.image as HTMLImageElement;
          c.drawImage(
            im,
            ((a % 2) * im.width) / 2,
            (Math.floor(a / 2) * im.height) / 2,
            im.width / 2,
            im.height / 2,
            21,
            21,
            556,
            556,
          );
          x = 626;
        }
        function line(str: string, y: number, size: number, col = "#f6faff") {
          c.font = "bold " + size + "px Arial";
          c.fillStyle = col;
          c.fillText(str, x, y, 1470 - x);
        }
        line(
          win
            ? "POWERPLAY    /    CHAMPIONS"
            : p
              ? "LOT " +
                String(v.lot).padStart(3, "0") +
                "   /   " +
                v.phase.toUpperCase()
              : "POWERPLAY    /    LIVE",
          108,
          55,
          "#f9c76b",
        );
        line(
          win
            ? win.team + "   •   " + win.nick
            : p
              ? p.name.toUpperCase()
              : "AUCTION NIGHT",
          241,
          97,
        );
        line(
          win
            ? win.score + " POINTS"
            : p
              ? [p.role, p.country, "RATING " + p.rating].join("    /    ")
              : v.phase.toUpperCase(),
          329,
          47,
          "#8ee6ff",
        );
        line(
          win
            ? "SEASON WINNER"
            : p
              ? (v.leader || "BASE") + "   " + money(v.price || p.base)
              : "10 TEAMS    /    ONE TROPHY",
          486,
          88,
          "#ffd785",
        );
        if (p) line("ROLE ARTWORK", 550, 28, "#94a9ca");
      }),
    [v.pid, v.price, v.leader, v.phase, img, v.lot, win?.team],
  );
  useEffect(() => () => map.dispose(), [map]);
  const ref = useRef<T.Mesh>(null!);
  useFrame(({ clock }) => {
    ref.current.position.y =
      (final ? 5.65 : 5.12) + 0.055 * Math.sin(clock.elapsedTime * 1.8);
  });
  return (
    <mesh ref={ref} position={[0, 4.69, -3.82]}>
      <planeGeometry args={[10.5, 4.09]} />
      <meshBasicMaterial
        transparent
        opacity={0.98}
        toneMapped={false}
        map={map}
      />
    </mesh>
  );
}
function Stage({ v, hit }: { v: View; hit: () => void }) {
  const podium = useGLTF(assets[1], false, true),
    gavel = useGLTF(assets[2], false, true),
    cup = useGLTF(assets[3], false, true);
  const arm = useRef<T.Group>(null!),
    prize = useRef<T.Group>(null!),
    elapsed = useRef(5),
    fired = useRef(false);
  const last = useRef(v.started);
  useEffect(() => {
    if (v.started !== last.current && ["Sold", "Unsold"].includes(v.phase)) {
      elapsed.current = 0;
      fired.current = false;
    }
    last.current = v.started;
  }, [v.started, v.phase]);
  useFrame((_, dt) => {
    elapsed.current += dt;
    const a = elapsed.current;
    if (!fired.current && a >= 0.41 && a < 2) {
      hit();
      fired.current = true;
    }
    arm.current.rotation.z = -(a < 0.25
      ? -0.2 - 0.51 * Math.sin(a * 6.28)
      : a < 0.41
        ? -0.71 * (1 - ((a - 0.25) / 0.16) ** 2)
        : -0.2 * (1 - Math.exp(-(a - 0.41) * 6)));
    if (v.phase === "Final") {
      prize.current.rotation.y += dt * 0.8;
      prize.current.scale.setScalar(
        T.MathUtils.damp(prize.current.scale.x, 0.56, 4, dt),
      );
    }
  });
  return (
    <group position={[0, 0.54, -3.45]}>
      <primitive object={podium.scene} />
      <group
        visible={v.phase !== "Final"}
        ref={arm}
        position={[-1.12, 1.716, 0]}
      >
        <primitive object={gavel.scene} position={[1.12, -0.229, 0]} />
      </group>
      <group
        visible={v.phase === "Final"}
        ref={prize}
        position={[0, 1.487, 0]}
        scale={0.01}
      >
        <primitive object={cup.scene} />
      </group>
    </group>
  );
}
function Guard({ lite }: { lite: () => void }) {
  const { gl, setDpr } = useThree(),
    sample = useRef({ sec: 0, count: 0, slow: 0 });
  useEffect(() => {
    const canvas = gl.domElement;
    const lost = (e: Event) => {
      e.preventDefault();
      lite();
    };
    canvas.addEventListener("webglcontextlost", lost);
    return () => {
      canvas.removeEventListener("webglcontextlost", lost);
      gl.renderLists.dispose();
    };
  }, [gl]);
  useFrame((_, dt) => {
    if (gl.info.render.frame > 5) gl.shadowMap.autoUpdate = false;
    const a = sample.current;
    if (document.hidden) return;
    a.sec += dt;
    a.count++;
    if (a.sec > 2) {
      const fps = a.count / a.sec,
        ratio = gl.getPixelRatio();
      canvasStats(gl, fps);
      if (fps < 41) setDpr(Math.max(0.65, ratio * 0.78));
      else if (fps > 56 && ratio < Math.min(window.devicePixelRatio, 2))
        setDpr(Math.min(window.devicePixelRatio, 2, ratio + 0.1));
      a.slow = fps < 14 ? a.slow + 1 : 0;
      if (a.slow >= 3) lite();
      a.sec = 0;
      a.count = 0;
    }
  });
  return null;
}
function canvasStats(gl: T.WebGLRenderer, fps: number) {
  gl.domElement.dataset.fps = String(Math.round(fps));
  gl.domElement.dataset.calls = String(gl.info.render.calls);
}
function Scene({ v, hit }: { v: View; hit: () => void }) {
  const { camera, size } = useThree();
  useEffect(() => {
    camera.position.set(0, 6.85, 14.6);
    camera.lookAt(0, 2.26, 0);
    const c = camera as T.PerspectiveCamera;
    c.fov = Math.max(
      42,
      (2 * Math.atan(0.78 / (size.width / size.height)) * 180) / Math.PI,
    );
    c.updateProjectionMatrix();
  }, [size, camera]);
  const env = useEnvironment({ files: "/studio.hdr" });
  const loaded = [
      useGLTF(assets[0], false, true),
      useGLTF(assets[1], false, true),
      useGLTF(assets[2], false, true),
      useGLTF(assets[3], false, true),
    ],
    image = useTexture("/roles.png");
  useEffect(
    () => () => {
      for (const gltf of loaded)
        gltf.scene.traverse((o) => {
          if (o instanceof T.Mesh) {
            o.geometry.dispose();
            for (const m of [o.material].flat()) m.dispose();
          }
        });
      env.dispose();
      useEnvironment.clear({ files: "/studio.hdr" });
      image.dispose();
      useTexture.clear("/roles.png");
      useGLTF.clear(assets);
      assets.forEach((a) => useGLTF.clear(a));
    },
    [],
  );
  return (
    <>
      <color attach="background" args={["#070e1e"]} />
      <Environment map={env} environmentIntensity={0.78} />
      <ambientLight intensity={0.65} />
      <directionalLight
        castShadow
        position={[5, 10, 4]}
        intensity={2.3}
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-11}
        shadow-camera-right={11}
        shadow-camera-bottom={-10}
        shadow-camera-top={10}
        shadow-normalBias={0.035}
      />
      <pointLight position={[0, 5, 1]} color="#8fcaff" intensity={32} />
      <Architecture />
      <Furniture />
      <Stage v={v} hit={hit} />
      <Board v={v} />
      {ids.map((t, i) => (
        <Desk key={t} t={t} i={i} v={v} />
      ))}
    </>
  );
}
export default function Hall({
  v,
  lite,
  hit,
}: {
  v: View;
  lite: () => void;
  hit: () => void;
}) {
  return (
    <Canvas
      dpr={Math.min(window.devicePixelRatio, 2)}
      shadows
      camera={{ near: 0.25, far: 55 }}
      gl={{ antialias: true, powerPreference: "high-performance" }}
      fallback={<span>WebGL unavailable. Select Lite.</span>}
    >
      <Guard lite={lite} />
      <Suspense fallback={null}>
        <Scene v={v} hit={hit} />
      </Suspense>
    </Canvas>
  );
}
