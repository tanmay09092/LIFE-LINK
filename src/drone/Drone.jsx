import React, { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { MathUtils } from "three";
import { getDroneGeometry } from "./modelGeometry";

// The landscape uses the same complete aircraft as the inspection workbench.
// origin = center of body, Y = up, +Z = forward; the skids rest at Y = -0.87.
export default function Drone({
  spinning = false,
  exploded = false,
  selected,
  onSelect,
  ...props
}) {
  const assemblies = useMemo(getDroneGeometry, []);
  const groups = useRef([]);
  const spread = useRef(exploded ? 1 : 0);
  useFrame((_, delta) => {
    spread.current = MathUtils.damp(
      spread.current,
      exploded ? 1 : 0,
      6,
      Math.min(delta, 0.08),
    );
    assemblies.forEach((assembly, i) => {
      const object = groups.current[i];
      if (!object) return;
      const [x, y, z] = assembly.origin;
      const [dx, dy, dz] = assembly.offset;
      object.position.set(
        x + dx * spread.current,
        y + dy * spread.current,
        z + dz * spread.current,
      );
      if (spinning && assembly.spin) {
        object.rotation.y += assembly.spin * Math.min(delta, 0.08) * 29;
      }
    });
  });

  return (
    <group {...props} dispose={null}>
      {assemblies.map((assembly, index) => (
        <group
          key={index}
          ref={(node) => {
            groups.current[index] = node;
          }}
          position={assembly.origin}
          rotation={[0, assembly.spin ? assembly.spin * 0.58 : 0, 0]}
          onClick={
            onSelect
              ? (event) => {
                  // Orbit drags can end over another part. Only a click selects it.
                  if (event.delta > 4) return;
                  event.stopPropagation();
                  onSelect(assembly.id);
                }
              : undefined
          }
        >
          {assembly.surfaces.map((surface) => (
            <mesh
              key={surface.finish}
              castShadow
              receiveShadow
              geometry={surface.geometry}
              material={
                selected === assembly.id ? surface.highlighted : surface.normal
              }
            />
          ))}
        </group>
      ))}
    </group>
  );
}
