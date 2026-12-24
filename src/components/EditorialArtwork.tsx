import React from "react";

interface EditorialArtworkProps {
  variant: "lampshade" | "monolith-award" | "enclosure" | "bracket";
  className?: string;
}

/**
 * Quiet architectural technical-studio studies used as high-resolution vector artwork
 * for clearly labelled Studio Samples until physical studio photography is supplied.
 */
export function EditorialArtwork({ variant, className = "" }: EditorialArtworkProps) {
  if (variant === "lampshade") {
    return (
      <svg
        viewBox="0 0 800 540"
        className={`h-full w-full bg-[#151515] ${className}`}
        role="img"
        aria-label="Pleated folded lampshade studio sample elevation"
      >
        <rect width="800" height="540" fill="#151515" />
        {/* Subtle studio horizon line */}
        <line x1="60" y1="448" x2="740" y2="448" stroke="#262626" strokeWidth="1" />
        {/* Architectural pleated lampshade silhouette with directional light facets */}
        <g transform="translate(400 265)">
          <polygon points="-145,165 -112,-145 -85,-145 -105,165" fill="#2A2825" />
          <polygon points="-105,165 -85,-145 -52,-145 -58,165" fill="#DFD9CE" />
          <polygon points="-58,165 -52,-145 -18,-145 -12,165" fill="#3A3733" />
          <polygon points="-12,165 -18,-145 18,-145 34,165" fill="#F0EBE1" />
          <polygon points="34,165 18,-145 54,-145 78,165" fill="#4B4742" />
          <polygon points="78,165 54,-145 86,-145 114,165" fill="#CFC8BC" />
          <polygon points="114,165 86,-145 112,-145 145,165" fill="#242220" />
          {/* Active slice datum line */}
          <line x1="-175" y1="22" x2="175" y2="22" stroke="#FF641E" strokeWidth="1.5" strokeDasharray="4 4" />
          <rect x="182" y="12" width="76" height="20" fill="#151515" stroke="#FF641E" strokeWidth="1" />
          <text x="220" y="26" textAnchor="middle" fill="#FF641E" fontSize="10" fontFamily="monospace">
            Z 72.0 mm
          </text>
          {/* Rim lines */}
          <ellipse cx="0" cy="-145" rx="112" ry="14" fill="none" stroke="#3D3A36" strokeWidth="1" />
          <ellipse cx="0" cy="165" rx="145" ry="18" fill="none" stroke="#3D3A36" strokeWidth="1" />
        </g>
        <text x="36" y="42" fill="#767169" fontSize="11" fontFamily="monospace" letterSpacing="2">
          STUDIO SAMPLE · 01 / PLEATED SHADE
        </text>
        <text x="36" y="508" fill="#767169" fontSize="11" fontFamily="monospace">
          128 × 128 × 144 MM · MATTE PLA · 0.20 MM LAYER
        </text>
      </svg>
    );
  }

  if (variant === "monolith-award") {
    return (
      <svg
        viewBox="0 0 600 720"
        className={`h-full w-full bg-[#151515] ${className}`}
        role="img"
        aria-label="Stepped monolith award memento studio sample"
      >
        <rect width="600" height="720" fill="#151515" />
        <line x1="60" y1="600" x2="540" y2="600" stroke="#262626" strokeWidth="1" />
        {/* Stepped architectural monolith */}
        <g transform="translate(300 355)">
          {/* Shadow base */}
          <polygon points="-110,220 110,220 140,245 -80,245" fill="#1D1D1D" />
          {/* Main dark obsidian faces */}
          <polygon points="-85,220 -85,-195 25,-225 25,220" fill="#222222" stroke="#343434" strokeWidth="1" />
          <polygon points="25,220 25,-225 95,-175 95,195" fill="#191919" stroke="#2E2E2E" strokeWidth="1" />
          {/* Stepped chamfer notch */}
          <polygon points="-58,-115 2,-130 2,-18 -58,-4" fill="#131313" stroke="#3A3A3A" strokeWidth="1" />
          {/* Subtle brass/orange inlay line */}
          <line x1="-58" y1="150" x2="25" y2="150" stroke="#FF641E" strokeWidth="2" />
          {/* Dimension ticks */}
          <line x1="-125" y1="-225" x2="-125" y2="220" stroke="#303030" strokeWidth="1" />
          <text x="-138" y="4" textAnchor="end" fill="#767169" fontSize="11" fontFamily="monospace">
            165 mm
          </text>
        </g>
        <text x="36" y="44" fill="#767169" fontSize="11" fontFamily="monospace" letterSpacing="2">
          STUDIO SAMPLE · 02 / MONOLITH MEMENTO
        </text>
        <text x="36" y="684" fill="#767169" fontSize="11" fontFamily="monospace">
          72 × 48 × 165 MM · OBSIDIAN MATTE PLA
        </text>
      </svg>
    );
  }

  if (variant === "enclosure") {
    return (
      <svg
        viewBox="0 0 700 500"
        className={`h-full w-full bg-[#151515] ${className}`}
        role="img"
        aria-label="Split instrument housing prototype studio sample"
      >
        <rect width="700" height="500" fill="#151515" />
        {/* Exploded two-shell isometric schematic */}
        <g transform="translate(350 255)">
          {/* Lower tray */}
          <polygon points="-170,65 0,130 170,65 0,0" fill="#232528" stroke="#3E4145" strokeWidth="1.2" />
          <polygon points="-170,65 -170,105 0,170 0,130" fill="#1C1E20" stroke="#35383C" strokeWidth="1.2" />
          <polygon points="170,65 170,105 0,170 0,130" fill="#17191B" stroke="#303337" strokeWidth="1.2" />
          {/* Internal standoffs */}
          <circle cx="-75" cy="65" r="7" fill="none" stroke="#FF641E" strokeWidth="1.2" />
          <circle cx="75" cy="65" r="7" fill="none" stroke="#FF641E" strokeWidth="1.2" />
          <circle cx="0" cy="34" r="7" fill="none" stroke="#A8A298" strokeWidth="1" />
          <circle cx="0" cy="96" r="7" fill="none" stroke="#A8A298" strokeWidth="1" />
          {/* Upper lid offset vertically */}
          <g transform="translate(0 -95)">
            <polygon points="-170,35 0,100 170,35 0,-30" fill="#2C2F33" stroke="#4D5157" strokeWidth="1.2" />
            <polygon points="-170,35 -170,56 0,121 0,100" fill="#212326" stroke="#3A3D42" strokeWidth="1.2" />
            <polygon points="170,35 170,56 0,121 0,100" fill="#1A1C1E" stroke="#323539" strokeWidth="1.2" />
            {/* Vent slots */}
            <line x1="-55" y1="12" x2="-15" y2="-4" stroke="#101010" strokeWidth="3" />
            <line x1="-42" y1="18" x2="-2" y2="2" stroke="#101010" strokeWidth="3" />
            <line x1="-29" y1="24" x2="11" y2="8" stroke="#101010" strokeWidth="3" />
          </g>
        </g>
        <text x="36" y="42" fill="#767169" fontSize="11" fontFamily="monospace" letterSpacing="2">
          STUDIO SAMPLE · 03 / INSTRUMENT HOUSING
        </text>
        <text x="36" y="468" fill="#767169" fontSize="11" fontFamily="monospace">
          94 × 62 × 34 MM · CARBON PETG · 0.12 MM FINE
        </text>
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 700 500"
      className={`h-full w-full bg-[#151515] ${className}`}
      role="img"
      aria-label="Asymmetrical cantilever bracket functional part studio sample"
    >
      <rect width="700" height="500" fill="#151515" />
      <g transform="translate(350 265)">
        {/* Base plate */}
        <polygon points="-175,85 -20,145 145,75 -10,15" fill="#272727" stroke="#444444" strokeWidth="1.2" />
        <polygon points="-175,85 -175,112 -20,172 -20,145" fill="#1C1C1C" stroke="#383838" strokeWidth="1.2" />
        {/* Vertical column */}
        <polygon points="-140,65 -140,-105 -55,-72 -55,98" fill="#FF641E" fillOpacity="0.88" stroke="#FF8B57" strokeWidth="1" />
        {/* Cantilever arm (overhang) */}
        <polygon points="-55,-72 135,-140 165,-118 -25,-50" fill="#FF641E" stroke="#FF9B6E" strokeWidth="1" />
        <polygon points="-25,-50 165,-118 165,-82 -25,-14" fill="#C94B12" stroke="#9E390B" strokeWidth="1" />
        {/* Dashed support zone annotation */}
        <line x1="25" y1="-32" x2="25" y2="95" stroke="#A8A298" strokeWidth="1" strokeDasharray="3 4" />
        <line x1="95" y1="-58" x2="95" y2="68" stroke="#A8A298" strokeWidth="1" strokeDasharray="3 4" />
        <text x="115" y="18" fill="#A8A298" fontSize="10" fontFamily="monospace">
          OVERHANG ZONE
        </text>
      </g>
      <text x="36" y="42" fill="#767169" fontSize="11" fontFamily="monospace" letterSpacing="2">
        STUDIO SAMPLE · 04 / CANTILEVER BRACKET
      </text>
      <text x="36" y="468" fill="#767169" fontSize="11" fontFamily="monospace">
        68 × 42 × 46 MM · FUNCTIONAL PETG · SUPPORTS
      </text>
    </svg>
  );
}
