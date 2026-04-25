#!/bin/bash
# =============================================================
# ZKPVote — Circuit Compilation & Trusted Setup
# =============================================================
# This script:
#   1. Compiles Circom circuits to R1CS + WASM + C++
#   2. Downloads Powers of Tau ceremony file
#   3. Runs Phase 2 setup (circuit-specific)
#   4. Exports proving key, verification key, and Solidity verifier
#
# Requirements:
#   - circom 2.0+ (cargo install --git https://github.com/iden3/circom)
#   - snarkjs (npm install -g snarkjs)
#   - node 18+
#
# Usage:
#   chmod +x scripts/setup_circuits.sh
#   ./scripts/setup_circuits.sh
# =============================================================

set -e  # Exit on any error

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ZKP_DIR="$(dirname "$SCRIPT_DIR")"
BUILD_DIR="$ZKP_DIR/build"
KEYS_DIR="$ZKP_DIR/keys"
PTAU_DIR="$ZKP_DIR/ptau"

echo ""
echo "🔐 ZKPVote Circuit Setup"
echo "========================"
echo "ZKP Dir:   $ZKP_DIR"
echo "Build Dir: $BUILD_DIR"
echo "Keys Dir:  $KEYS_DIR"
echo ""

# Create directories
mkdir -p "$BUILD_DIR" "$KEYS_DIR" "$PTAU_DIR"

# ─────────────────────────────────────────────────────────────
# Step 1: Check dependencies
# ─────────────────────────────────────────────────────────────
echo "[1/7] Checking dependencies..."

if ! command -v circom &> /dev/null; then
    echo "❌ circom not found. Install via:"
    echo "   curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh"
    echo "   cargo install --git https://github.com/iden3/circom circom"
    exit 1
fi

if ! command -v snarkjs &> /dev/null; then
    echo "   Installing snarkjs globally..."
    npm install -g snarkjs
fi

CIRCOM_VER=$(circom --version 2>&1)
SNARKJS_VER=$(snarkjs --version 2>&1)
echo "   ✅ circom: $CIRCOM_VER"
echo "   ✅ snarkjs: $SNARKJS_VER"

# ─────────────────────────────────────────────────────────────
# Step 2: Install circuit dependencies
# ─────────────────────────────────────────────────────────────
echo ""
echo "[2/7] Installing circuit dependencies (circomlib)..."
cd "$ZKP_DIR"
npm install
echo "   ✅ circomlib installed"

# ─────────────────────────────────────────────────────────────
# Step 3: Compile circuits
# ─────────────────────────────────────────────────────────────
echo ""
echo "[3/7] Compiling circuits..."

compile_circuit() {
    local circuit_name=$1
    local circuit_file="$ZKP_DIR/circuits/${circuit_name}.circom"
    local out_dir="$BUILD_DIR/${circuit_name}_js"

    echo "   Compiling: ${circuit_name}.circom"

    circom "$circuit_file" \
        --r1cs \
        --wasm \
        --sym \
        --c \
        --output "$BUILD_DIR" \
        --prime bn128 \
        2>&1 | sed 's/^/     /'

    echo "   ✅ ${circuit_name} compiled"
    echo "      R1CS:  $BUILD_DIR/${circuit_name}.r1cs"
    echo "      WASM:  $BUILD_DIR/${circuit_name}_js/${circuit_name}.wasm"
}

compile_circuit "vote"
compile_circuit "identity"

# Print constraint counts
echo ""
echo "   Circuit statistics:"
snarkjs r1cs info "$BUILD_DIR/vote.r1cs" 2>&1 | grep -E "(Constraints|Labels|Public|Private)"

# ─────────────────────────────────────────────────────────────
# Step 4: Powers of Tau (trusted setup phase 1)
# ─────────────────────────────────────────────────────────────
echo ""
echo "[4/7] Setting up Powers of Tau..."

PTAU_FILE="$PTAU_DIR/powersOfTau28_hez_final_15.ptau"

if [ ! -f "$PTAU_FILE" ]; then
    echo "   Downloading Powers of Tau file (Hermez ceremony, 2^15 = 32768 constraints)..."
    echo "   (For production with >32768 constraints, use powersOfTau28_hez_final_20.ptau)"
    curl -L \
        "https://hermez.s3-eu-west-1.amazonaws.com/powersOfTau28_hez_final_15.ptau" \
        -o "$PTAU_FILE" \
        --progress-bar

    if [ $? -ne 0 ]; then
        echo "   Download failed. Generating local PTAU (DEV ONLY — NOT SECURE FOR PRODUCTION)..."
        snarkjs powersoftau new bn128 15 "$PTAU_DIR/pot15_0000.ptau" -v
        snarkjs powersoftau contribute "$PTAU_DIR/pot15_0000.ptau" "$PTAU_DIR/pot15_0001.ptau" \
            --name="Dev contribution" -v -e="some random entropy $(date)"
        snarkjs powersoftau prepare phase2 "$PTAU_DIR/pot15_0001.ptau" "$PTAU_FILE" -v
        echo "   ✅ Local PTAU generated (DEV ONLY)"
    else
        echo "   ✅ PTAU downloaded"
    fi
else
    echo "   ✅ PTAU already exists: $PTAU_FILE"
fi

# ─────────────────────────────────────────────────────────────
# Step 5: Phase 2 trusted setup (circuit-specific)
# ─────────────────────────────────────────────────────────────
echo ""
echo "[5/7] Running Phase 2 setup..."

setup_circuit_keys() {
    local circuit_name=$1
    echo "   Processing: $circuit_name"

    # Phase 2 init
    snarkjs groth16 setup \
        "$BUILD_DIR/${circuit_name}.r1cs" \
        "$PTAU_FILE" \
        "$KEYS_DIR/${circuit_name}_0000.zkey" \
        2>&1 | tail -3 | sed 's/^/     /'

    # Contribute randomness (for production: use multi-party ceremony)
    snarkjs zkey contribute \
        "$KEYS_DIR/${circuit_name}_0000.zkey" \
        "$KEYS_DIR/${circuit_name}_0001.zkey" \
        --name="ZKPVote Dev Contribution" \
        -v \
        -e="$(openssl rand -hex 32)" \
        2>&1 | tail -3 | sed 's/^/     /'

    # Apply beacon (simulates random beacon — for production use real beacon)
    snarkjs zkey beacon \
        "$KEYS_DIR/${circuit_name}_0001.zkey" \
        "$KEYS_DIR/${circuit_name}_final.zkey" \
        0102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f \
        10 \
        -n="Final Beacon" \
        2>&1 | tail -3 | sed 's/^/     /'

    # Export verification key (JSON — used by backend to verify off-chain)
    snarkjs zkey export verificationkey \
        "$KEYS_DIR/${circuit_name}_final.zkey" \
        "$KEYS_DIR/${circuit_name}_verification_key.json"

    echo "   ✅ ${circuit_name} keys generated"
}

setup_circuit_keys "vote"
setup_circuit_keys "identity"

# ─────────────────────────────────────────────────────────────
# Step 6: Export Solidity verifier
# ─────────────────────────────────────────────────────────────
echo ""
echo "[6/7] Exporting Solidity verifier..."

snarkjs zkey export solidityverifier \
    "$KEYS_DIR/vote_final.zkey" \
    "$ZKP_DIR/../contracts/GeneratedVerifier.sol"

echo "   ✅ Solidity verifier: contracts/GeneratedVerifier.sol"
echo "   ⚠️  Review and integrate GeneratedVerifier.sol into ZKPVerifier.sol"

# ─────────────────────────────────────────────────────────────
# Step 7: Test proof generation
# ─────────────────────────────────────────────────────────────
echo ""
echo "[7/7] Testing proof generation with sample inputs..."

cat > "$ZKP_DIR/proofs/test_input.json" << 'EOF'
{
  "merkle_root": "12345678901234567890123456789012345678901234567890123456789012345",
  "nullifier": "98765432109876543210987654321098765432109876543210987654321098765",
  "candidate_id": "1",
  "election_id": "1",
  "voter_secret": "11111111111111111111111111111111111111111111111111111111111111111",
  "biometric_hash": "22222222222222222222222222222222222222222222222222222222222222222",
  "merkle_path": ["0","0","0","0","0","0","0","0","0","0","0","0","0","0","0","0","0","0","0","0"],
  "merkle_indices": ["0","0","0","0","0","0","0","0","0","0","0","0","0","0","0","0","0","0","0","0"]
}
EOF

echo "   Sample input created: zkp/proofs/test_input.json"
echo ""
echo "   To manually test proof generation:"
echo "   cd zkp && node scripts/generate_proof.js proofs/test_input.json"

# ─────────────────────────────────────────────────────────────
# Done
# ─────────────────────────────────────────────────────────────
echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "✅ Circuit setup complete!"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""
echo "Files generated:"
echo "  circuits: build/vote.r1cs, build/vote_js/vote.wasm"
echo "  keys:     keys/vote_final.zkey, keys/vote_verification_key.json"
echo "  verifier: contracts/GeneratedVerifier.sol"
echo ""
echo "⚠️  PRODUCTION NOTE:"
echo "  The trusted setup used here is for development only."
echo "  For production, run a multi-party computation (MPC) ceremony"
echo "  using snarkjs zkey contribute with multiple independent parties."
echo ""
