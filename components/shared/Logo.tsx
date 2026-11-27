import Image from "next/image";
import Link from "next/link";

export function Logo() {
  return (
    <Link className="brand" href="/">
      <span className="brand-mark">
        <Image src="/logos/smarthire.svg" alt="" fill sizes="44px" />
      </span>
      <Image className="brand-name" src="/logos/smarthire-name.svg" alt="SmartHire Agent" width={138} height={39} />
    </Link>
  );
}
