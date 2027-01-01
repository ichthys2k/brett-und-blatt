/*
 * Auf einfachen Tablets und Handys kostet das physikalische Licht der Standard-Stoffe viel Rechenzeit je Bildpunkt. Dort
 * rechnen sie nur den matten Anteil: Farben, Bilder, eigene Zusätze (Wetter, Mauern, Boden) und Schatten bleiben, Glanz und
 * Spiegelung entfallen. Die Stoffe selbst bleiben unangetastet, nur der gemeinsame Shader-Baustein von three bekommt andere
 * Lichtfunktionen. Muss vor dem ersten Übersetzen eines Shaders laufen.
 */
import { ShaderChunk } from 'three';

export const MATT_GLSL = /* glsl */ `
void RE_Direct_Matt( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.directDiffuse += saturate( dot( geometryNormal, directLight.direction ) ) * directLight.color * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Matt( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectSpecular_Matt( const in vec3 radiance, const in vec3 clearcoatRadiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {}
#undef RE_Direct
#define RE_Direct RE_Direct_Matt
#undef RE_IndirectDiffuse
#define RE_IndirectDiffuse RE_IndirectDiffuse_Matt
#undef RE_IndirectSpecular
#define RE_IndirectSpecular RE_IndirectSpecular_Matt
`;

export function matteStoffe(): void {
  if (ShaderChunk.lights_physical_pars_fragment.includes('RE_Direct_Matt')) return;
  ShaderChunk.lights_physical_pars_fragment += MATT_GLSL;
}
