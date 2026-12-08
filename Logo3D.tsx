interface Logo3DProps {
  size: number;
  hoverable?: boolean;
  className?: string;
}

export default function Logo3D({ size, hoverable = false, className = '' }: Logo3DProps) {
  return (
    <div className={`logo-3d-scene ${hoverable ? 'logo-3d-hover' : ''} ${className}`}>
      <img
        src="/lje90-cloud-logo.png"
        alt="LJE90S STUDIO"
        width={size}
        height="auto"
        className="logo-3d block"
        style={{ width: size, height: 'auto' }}
      />
    </div>
  );
}
